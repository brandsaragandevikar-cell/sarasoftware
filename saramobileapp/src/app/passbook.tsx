import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Coins, Download, Gift, Wallet } from 'lucide-react-native';
import { Colors } from '../theme/colors';
import { useAuthStore } from '../store/useAuthStore';
import {
  schemesApi,
  type InstallmentRecord,
  type SchemePassbook,
  type SchemeSummary,
} from '../services/schemesApi';
import {
  formatDueWindow,
  formatINR,
  formatPassbookDate,
  sortSchemesForPassbook,
} from '../utils/passbook';

type RowStatus = NonNullable<InstallmentRecord['displayStatus']> | 'CREDITED' | 'EXPECTED' | 'FORFEITED';

const STATUS_STYLE: Record<RowStatus, { label: string; bg: string; fg: string }> = {
  PAID: { label: 'Paid', bg: '#DCFCE7', fg: '#166534' },
  DUE: { label: 'Due', bg: '#FEF3C7', fg: '#92400E' },
  GRACE: { label: 'Pay by 15th', bg: '#FFEDD5', fg: '#9A3412' },
  OVERDUE: { label: 'Overdue', bg: '#FEE2E2', fg: '#991B1B' },
  UPCOMING: { label: 'Upcoming', bg: '#F3F4F6', fg: '#4B5563' },
  CANCELLED: { label: 'Cancelled', bg: '#F3F4F6', fg: '#6B7280' },
  CREDITED: { label: 'Credited', bg: '#DCFCE7', fg: '#166534' },
  EXPECTED: { label: 'Expected', bg: '#EDE9FE', fg: '#5B21B6' },
  FORFEITED: { label: 'Forfeited', bg: '#F3F4F6', fg: '#6B7280' },
};

// Column widths for the horizontally scrollable table
const COL = { no: 40, due: 112, status: 96, paidOn: 104, receiptNo: 128, action: 92 };
const TABLE_WIDTH = Object.values(COL).reduce((a, b) => a + b, 0);

function StatusPill({ status }: { status: RowStatus }) {
  const s = STATUS_STYLE[status];
  return (
    <View style={[styles.pill, { backgroundColor: s.bg }]}>
      <Text style={[styles.pillText, { color: s.fg }]}>{s.label}</Text>
    </View>
  );
}

export default function PassbookScreen() {
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();
  const params = useLocalSearchParams<{ schemeId?: string }>();

  const [schemes, setSchemes] = useState<SchemeSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(params.schemeId ?? null);
  const [passbook, setPassbook] = useState<SchemePassbook | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingPassbook, setLoadingPassbook] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  const loadSchemes = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      setError(null);
      const list = sortSchemesForPassbook(await schemesApi.getMySchemes());
      setSchemes(list);
      setSelectedId((current) =>
        current && list.some((s) => s.id === current) ? current : (list[0]?.id ?? null),
      );
    } catch {
      setError('Could not load your schemes. Pull down to try again.');
    } finally {
      setLoadingList(false);
    }
  }, [isAuthenticated]);

  const loadPassbook = useCallback(async (schemeId: string) => {
    setLoadingPassbook(true);
    try {
      setError(null);
      const statement = await schemesApi.getSchemeStatement(schemeId);
      setPassbook(statement?.passbook ?? null);
    } catch {
      setError('Could not load the passbook. Pull down to try again.');
    } finally {
      setLoadingPassbook(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadSchemes();
    }, [loadSchemes]),
  );

  useEffect(() => {
    if (selectedId) void loadPassbook(selectedId);
  }, [selectedId, loadPassbook]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadSchemes();
    if (selectedId) await loadPassbook(selectedId);
    setRefreshing(false);
  }, [loadSchemes, loadPassbook, selectedId]);

  const selected = useMemo(() => schemes.find((s) => s.id === selectedId) ?? null, [schemes, selectedId]);

  const handleReceipt = useCallback(
    async (receiptNumber: string) => {
      if (!selected) return;
      setDownloading(receiptNumber);
      try {
        await schemesApi.downloadReceiptPdf(selected.id, receiptNumber);
      } catch {
        Alert.alert('Receipt not available', 'We could not download this receipt. Please try again.');
      } finally {
        setDownloading(null);
      }
    },
    [selected],
  );

  if (!isAuthenticated) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>Please sign in</Text>
        <Text style={styles.emptyText}>Sign in to see your Suvarna Samruddhi passbook.</Text>
      </View>
    );
  }

  if (loadingList) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={Colors.primary} />
      </View>
    );
  }

  if (schemes.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyTitle}>No scheme yet</Text>
        <Text style={styles.emptyText}>Join Sara Suvarna Samruddhi to start your gold savings passbook.</Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={() => router.replace('/gold-sip' as any)}>
          <Text style={styles.primaryBtnText}>Join Gold SIP</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const benefit = passbook?.maturityBenefit;
  const totalPayable = passbook?.totalPayableAmount ?? 0;
  const benefitAmount = benefit?.amount ?? passbook?.additionalMaturityBenefit80PctINR ?? 0;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
    >
      {schemes.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {schemes.map((s) => {
            const active = s.id === selectedId;
            return (
              <TouchableOpacity
                key={s.id}
                onPress={() => setSelectedId(s.id)}
                style={[styles.tab, active && styles.tabActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{s.schemeNumber}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {selected && (
        <View style={styles.headerCard}>
          <Text style={styles.schemeName}>Sara Suvarna Samruddhi</Text>
          <Text style={styles.schemeMeta}>
            {selected.schemeNumber} · {selected.branch?.name ?? ''}
          </Text>
          {passbook && (
            <Text style={styles.progressText}>
              {passbook.installmentsPaid} of {passbook.totalInstallments} installments paid
            </Text>
          )}
        </View>
      )}

      {error && <Text style={styles.error}>{error}</Text>}

      {loadingPassbook && !passbook ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 24 }} />
      ) : passbook ? (
        <>
          {/* Key figures above the table */}
          <View style={styles.statsRow}>
            <View style={styles.statCard}>
              <Wallet size={18} color={Colors.primary} />
              <Text style={styles.statValue}>{formatINR(selected?.monthlyInstallment ?? 0)}</Text>
              <Text style={styles.statLabel}>Monthly installment</Text>
            </View>
            <View style={styles.statCard}>
              <Gift size={18} color={Colors.primary} />
              <Text style={styles.statValue}>{formatINR(benefitAmount)}</Text>
              <Text style={styles.statLabel}>
                Shop adds in month {benefit?.installmentNumber ?? passbook.totalInstallments + 1}
              </Text>
            </View>
            <View style={styles.statCard}>
              <Coins size={18} color={Colors.goldDark} />
              <Text style={styles.statValue}>{passbook.totalGoldAccumulatedGm.toFixed(3)} gm</Text>
              <Text style={styles.statLabel}>22K gold so far</Text>
            </View>
          </View>

          {/* Installment table */}
          <View style={styles.tableCard}>
            <ScrollView horizontal showsHorizontalScrollIndicator>
              <View style={{ width: TABLE_WIDTH }}>
                <View style={[styles.row, styles.headRow]}>
                  <Text style={[styles.head, { width: COL.no }]}>No.</Text>
                  <Text style={[styles.head, { width: COL.due }]}>Due Date</Text>
                  <Text style={[styles.head, { width: COL.status }]}>Status</Text>
                  <Text style={[styles.head, { width: COL.paidOn }]}>Payment Date</Text>
                  <Text style={[styles.head, { width: COL.receiptNo }]}>Receipt No.</Text>
                  <Text style={[styles.head, { width: COL.action }]}>Receipt</Text>
                </View>

                {passbook.installments.map((inst) => {
                  const status: RowStatus =
                    inst.displayStatus ?? (inst.status === 'PAID' ? 'PAID' : inst.status === 'CANCELLED' ? 'CANCELLED' : 'UPCOMING');
                  return (
                    <View key={inst.installmentNumber} style={styles.row}>
                      <Text style={[styles.cell, styles.cellBold, { width: COL.no }]}>{inst.installmentNumber}</Text>
                      <Text style={[styles.cell, { width: COL.due }]}>
                        {formatDueWindow(inst.windowStartDate, inst.dueDate)}
                      </Text>
                      <View style={[styles.cellBox, { width: COL.status }]}>
                        <StatusPill status={status} />
                      </View>
                      <Text style={[styles.cell, { width: COL.paidOn }]}>{formatPassbookDate(inst.paidAt)}</Text>
                      <Text style={[styles.cell, { width: COL.receiptNo }]} numberOfLines={1}>
                        {inst.receiptNumber ?? '—'}
                      </Text>
                      <View style={[styles.cellBox, { width: COL.action }]}>
                        {inst.receiptNumber ? (
                          <TouchableOpacity
                            style={styles.receiptBtn}
                            onPress={() => void handleReceipt(inst.receiptNumber!)}
                            disabled={downloading === inst.receiptNumber}
                            accessibilityLabel={`Download receipt for installment ${inst.installmentNumber}`}
                          >
                            {downloading === inst.receiptNumber ? (
                              <ActivityIndicator size="small" color={Colors.primary} />
                            ) : (
                              <>
                                <Download size={13} color={Colors.primary} />
                                <Text style={styles.receiptBtnText}>PDF</Text>
                              </>
                            )}
                          </TouchableOpacity>
                        ) : (
                          <Text style={styles.cellMuted}>—</Text>
                        )}
                      </View>
                    </View>
                  );
                })}

                {/* Row 11: maturity benefit paid by the shop */}
                {benefit && (
                  <View style={[styles.row, styles.benefitRow]}>
                    <Text style={[styles.cell, styles.cellBold, { width: COL.no }]}>{benefit.installmentNumber}</Text>
                    <Text style={[styles.cell, { width: COL.due }]}>{formatPassbookDate(benefit.creditDate)}</Text>
                    <View style={[styles.cellBox, { width: COL.status }]}>
                      <StatusPill status={benefit.status} />
                    </View>
                    <Text style={[styles.cell, { width: COL.paidOn }]}>
                      {benefit.status === 'CREDITED' ? formatPassbookDate(benefit.creditDate) : '—'}
                    </Text>
                    <Text style={[styles.cell, styles.benefitText, { width: COL.receiptNo + COL.action }]}>
                      Shop benefit ({benefit.percentage}%): {formatINR(benefit.amount)}
                    </Text>
                  </View>
                )}
              </View>
            </ScrollView>
          </View>

          {/* Summary below the table */}
          <View style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>You pay in total</Text>
              <Text style={styles.summaryValue}>{formatINR(totalPayable)}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Paid so far</Text>
              <Text style={styles.summaryValue}>{formatINR(passbook.totalAmountPaid)}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Shop benefit ({benefit?.percentage ?? 80}%)</Text>
              <Text style={styles.summaryValue}>
                {benefit?.status === 'FORFEITED' ? '—' : `+ ${formatINR(benefitAmount)}`}
              </Text>
            </View>
            <View style={[styles.summaryRow, styles.summaryTotal]}>
              <Text style={styles.summaryTotalLabel}>Total value at maturity</Text>
              <Text style={styles.summaryTotalValue}>
                {formatINR(totalPayable + (benefit?.status === 'FORFEITED' ? 0 : benefitAmount))}
              </Text>
            </View>
            <Text style={styles.footnote}>
              {selected?.scheduleRule === 'PAYMENT_DATE'
                ? 'Each installment opens on your monthly date and should be paid within 5 days. A missed installment can still be paid later.'
                : 'Pay each installment between the 1st and 10th of the month (grace until the 15th) to keep your gold and the shop benefit.'}
            </Text>
          </View>

          <TouchableOpacity style={styles.primaryBtn} onPress={() => router.push('/gold-sip' as any)}>
            <Text style={styles.primaryBtnText}>Pay installment / manage scheme</Text>
          </TouchableOpacity>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 40 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: Colors.background },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: Colors.text, marginBottom: 6 },
  emptyText: { fontSize: 13.5, color: Colors.textSecondary, textAlign: 'center', marginBottom: 16 },
  error: { color: Colors.error, fontSize: 13, marginBottom: 10 },

  tabs: { gap: 8, paddingBottom: 12 },
  tab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  tabActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  tabText: { fontSize: 12.5, fontWeight: '600', color: Colors.textSecondary },
  tabTextActive: { color: Colors.textInverse },

  headerCard: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 14,
    marginBottom: 12,
  },
  schemeName: { fontSize: 16, fontWeight: '800', color: Colors.primaryDark },
  schemeMeta: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  progressText: { fontSize: 13, color: Colors.text, marginTop: 8, fontWeight: '600' },

  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  statCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 4,
  },
  statValue: { fontSize: 14, fontWeight: '800', color: Colors.text },
  statLabel: { fontSize: 10.5, color: Colors.textSecondary, textAlign: 'center' },

  tableCard: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    paddingHorizontal: 6,
  },
  headRow: { backgroundColor: Colors.primaryMuted, minHeight: 38 },
  head: { fontSize: 11, fontWeight: '700', color: Colors.primaryDark, paddingHorizontal: 4 },
  cell: { fontSize: 12, color: Colors.text, paddingHorizontal: 4 },
  cellBold: { fontWeight: '700' },
  cellBox: { paddingHorizontal: 4, alignItems: 'flex-start' },
  cellMuted: { fontSize: 12, color: Colors.textMuted },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillText: { fontSize: 11, fontWeight: '700' },
  receiptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    minWidth: 60,
    justifyContent: 'center',
  },
  receiptBtnText: { fontSize: 12, fontWeight: '700', color: Colors.primary },
  benefitRow: { backgroundColor: Colors.secondaryMuted, borderBottomWidth: 0 },
  benefitText: { fontWeight: '700', color: Colors.secondaryDark },

  summaryCard: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 14,
    marginBottom: 14,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  summaryLabel: { fontSize: 13, color: Colors.textSecondary },
  summaryValue: { fontSize: 13, fontWeight: '700', color: Colors.text },
  summaryTotal: { borderTopWidth: 1, borderTopColor: Colors.border, marginTop: 6, paddingTop: 10 },
  summaryTotalLabel: { fontSize: 14, fontWeight: '800', color: Colors.primaryDark },
  summaryTotalValue: { fontSize: 15, fontWeight: '800', color: Colors.primaryDark },
  footnote: { fontSize: 11, color: Colors.textMuted, marginTop: 8, lineHeight: 15 },

  primaryBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  primaryBtnText: { color: Colors.textInverse, fontSize: 14, fontWeight: '700' },
});
