import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ShoppingBag, MapPin, Calendar, Receipt, Sparkles, LogIn } from 'lucide-react-native';
import { Colors } from '../theme/colors';
import { useAuthStore } from '../store/useAuthStore';
import { staffApi, JewelleryInvoiceRecord } from '../services/staffApi';
import { purityLabel } from '../utils/purityLabel';

export default function MyPurchasesScreen() {
  const router = useRouter();
  const { isAuthenticated, user } = useAuthStore();
  const [invoices, setInvoices] = useState<JewelleryInvoiceRecord[]>([]);
  const [loading, setLoading] = useState(() => Boolean(isAuthenticated && user?.role === 'CUSTOMER'));

  useEffect(() => {
    if (!isAuthenticated || user?.role !== 'CUSTOMER') {
      return;
    }

    let active = true;
    const fetchPurchases = async () => {
      setLoading(true);
      const list = await staffApi.getMyPurchases();
      if (active) {
        setInvoices(list);
        setLoading(false);
      }
    };

    void fetchPurchases();
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.role]);

  if (!isAuthenticated) {
    return (
      <View style={styles.centerBox}>
        <ShoppingBag size={42} color={Colors.gold} />
        <Text style={styles.emptyTitle}>Sign In to View Your Purchases</Text>
        <Text style={styles.emptySub}>
          View all your SARA jewellery bills, purity details, and receipts across every showroom branch.
        </Text>
        <TouchableOpacity style={styles.signInBtn} onPress={() => router.push('/(auth)/login-phone')}>
          <LogIn size={16} color="#FFF" />
          <Text style={styles.signInBtnText}>Sign In with Mobile OTP</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const totalSpent = invoices.reduce((s, i) => s + i.totalAmount, 0);
  const totalGoldGm = Number(invoices.reduce((s, i) => s + i.totalGoldWeightGm, 0).toFixed(3));
  const uniqueBranches = new Set(invoices.map((i) => i.branch?.id)).size;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.summaryBanner}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryStat}>
            <Text style={styles.statLabel}>TOTAL SPEND</Text>
            <Text style={styles.statValue}>₹{totalSpent.toLocaleString('en-IN')}</Text>
          </View>
          <View style={styles.summaryStat}>
            <Text style={styles.statLabel}>GOLD BOUGHT</Text>
            <Text style={[styles.statValue, { color: Colors.goldLight }]}>{totalGoldGm} gm</Text>
          </View>
          <View style={styles.summaryStat}>
            <Text style={styles.statLabel}>BRANCHES</Text>
            <Text style={styles.statValue}>{uniqueBranches}</Text>
          </View>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ marginTop: 32 }} />
      ) : invoices.length === 0 ? (
        <View style={styles.emptyCard}>
          <Sparkles size={28} color={Colors.goldDark} />
          <Text style={styles.emptyTitle}>No Jewellery Bills Yet</Text>
          <Text style={styles.emptySub}>
            Any jewellery purchased at any SARA showroom branch will appear here automatically.
          </Text>
        </View>
      ) : (
        invoices.map((inv) => (
          <View key={inv.id} style={styles.invoiceCard}>
            <View style={styles.invoiceTop}>
              <View>
                <Text style={styles.invoiceNo}>{inv.invoiceNumber}</Text>
                <View style={styles.metaRow}>
                  <MapPin size={12} color={Colors.goldDark} />
                  <Text style={styles.metaText}>
                    {inv.branch.name} ({inv.branch.code})
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Calendar size={12} color={Colors.textMuted} />
                  <Text style={styles.metaText}>
                    {new Date(inv.purchasedAt).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </Text>
                </View>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.totalAmount}>₹{inv.totalAmount.toLocaleString('en-IN')}</Text>
                <View style={styles.statusBadge}>
                  <Text style={styles.statusText}>{inv.status}</Text>
                </View>
              </View>
            </View>

            <View style={styles.divider} />

            {inv.items.map((item) => (
              <View key={item.id} style={styles.itemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName}>{item.itemName}</Text>
                  <Text style={styles.itemSub}>
                    {item.material} • {purityLabel(item.purity, item.material)} • {item.netWeightGm} gm × {item.quantity}
                  </Text>
                </View>
                <Text style={styles.itemPrice}>₹{item.lineTotal.toLocaleString('en-IN')}</Text>
              </View>
            ))}

            {inv.payments.length > 0 && (
              <View style={styles.paymentFooter}>
                <Receipt size={13} color={Colors.textMuted} />
                <Text style={styles.paymentFooterText}>
                  Paid via {inv.payments.map((p) => p.paymentMode).join(', ')} •{' '}
                  {inv.payments[0]?.receiptNumber}
                </Text>
              </View>
            )}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16, paddingBottom: 36 },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
    backgroundColor: Colors.background,
  },
  summaryBanner: {
    backgroundColor: '#2E0746',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(218, 175, 95, 0.35)',
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryStat: { flex: 1, alignItems: 'center' },
  statLabel: { fontSize: 10, color: 'rgba(255,255,255,0.7)', fontWeight: '700', letterSpacing: 0.6 },
  statValue: { fontSize: 16, color: '#FFFFFF', fontWeight: '800', marginTop: 4 },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: Colors.text, marginTop: 12 },
  emptySub: { fontSize: 12.5, color: Colors.textSecondary, textAlign: 'center', marginTop: 6, lineHeight: 18 },
  signInBtn: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
  },
  signInBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  invoiceCard: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  invoiceTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  invoiceNo: { fontSize: 14, fontWeight: '800', color: Colors.primary },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  metaText: { fontSize: 11.5, color: Colors.textSecondary },
  totalAmount: { fontSize: 16, fontWeight: '800', color: Colors.text },
  statusBadge: {
    marginTop: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: 'rgba(22, 163, 74, 0.12)',
  },
  statusText: { fontSize: 10, fontWeight: '700', color: '#15803D' },
  divider: { height: 1, backgroundColor: Colors.borderLight, marginVertical: 10 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  itemName: { fontSize: 13, fontWeight: '700', color: Colors.text },
  itemSub: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
  itemPrice: { fontSize: 13, fontWeight: '700', color: Colors.text },
  paymentFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  paymentFooterText: { fontSize: 11, color: Colors.textMuted },
});
