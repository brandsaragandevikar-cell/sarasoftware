import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { Colors } from '../../theme/colors';
import {
  X,
  CreditCard,
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  Square,
  Receipt,
} from 'lucide-react-native';
import { InstallmentRecord, RazorpayOrderInit } from '../../services/schemesApi';

interface RazorpayModalProps {
  visible: boolean;
  order: RazorpayOrderInit | null;
  selectedMode: 'RAZORPAY' | 'UPI' | 'CARD' | 'NET_BANKING';
  onSelectMode: (mode: 'RAZORPAY' | 'UPI' | 'CARD' | 'NET_BANKING') => void;
  processing: boolean;
  onClose: () => void;
  onConfirmSuccess: () => void;
  onSimulateFailure: () => void;
}

export function RazorpayCheckoutModal({
  visible,
  order,
  selectedMode,
  onSelectMode,
  processing,
  onClose,
  onConfirmSuccess,
  onSimulateFailure,
}: RazorpayModalProps) {
  if (!order) return null;

  const modes: Array<{ key: 'RAZORPAY' | 'UPI' | 'CARD' | 'NET_BANKING'; label: string }> = [
    { key: 'UPI', label: 'UPI' },
    { key: 'CARD', label: 'Card' },
    { key: 'NET_BANKING', label: 'Net Banking' },
    { key: 'RAZORPAY', label: 'Razorpay' },
  ];

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View style={styles.headerLeft}>
              <CreditCard size={20} color={Colors.primary} />
              <Text style={styles.modalTitle}>
                {order.isTestMode ? 'Gold SIP Payment (Sandbox)' : 'Razorpay Checkout'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} disabled={processing}>
              <X size={20} color={Colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.razorpayBanner}>
            <Text style={styles.rzpBrand}>
              {order.isTestMode ? 'SARA JEWELLERS • TEST MODE (NO API KEY REQUIRED)' : 'SARA JEWELLERS • RAZORPAY'}
            </Text>
            <Text style={styles.rzpAmount}>₹{order.amount.toLocaleString('en-IN')}</Text>
            <Text style={styles.rzpMeta}>
              {order.schemeNumber} • Installment #{order.installmentNumber} of 10
            </Text>
            <Text style={styles.rzpOrderId}>Order ID: {order.orderId}</Text>
          </View>

          <Text style={styles.modeSelectLabel}>Select Payment Method</Text>
          <View style={styles.modeChipsRow}>
            {modes.map((m) => {
              const active = selectedMode === m.key;
              return (
                <TouchableOpacity
                  key={m.key}
                  style={[styles.modeChip, active && styles.modeChipActive]}
                  onPress={() => onSelectMode(m.key)}
                  disabled={processing}
                >
                  <Text style={[styles.modeChipText, active && styles.modeChipTextActive]}>
                    {m.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.rzpHint}>
            {order.isTestMode
              ? 'No Razorpay API keys needed in Sandbox mode. Confirm payment to credit 22K gold weight & generate your receipt.'
              : 'Authorize your Razorpay UPI / Card / Net Banking payment below.'}
          </Text>

          <TouchableOpacity
            style={[styles.primaryBtn, processing && styles.disabled]}
            onPress={onConfirmSuccess}
            disabled={processing}
          >
            {processing ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <>
                <CheckCircle2 size={18} color="#FFF" />
                <Text style={styles.primaryBtnText}>
                  Pay ₹{order.amount.toLocaleString('en-IN')} Now
                </Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secondaryDangerBtn, processing && styles.disabled]}
            onPress={onSimulateFailure}
            disabled={processing}
          >
            <Text style={styles.secondaryDangerText}>Record Payment Failure / Retry Later</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

interface CancelSchemeModalProps {
  visible: boolean;
  schemeNumber: string;
  totalAmountPaid: number;
  acknowledged: boolean;
  onToggleAck: () => void;
  reason: string;
  onChangeReason: (text: string) => void;
  submitting: boolean;
  onClose: () => void;
  onConfirmCancel: () => void;
}

export function CancelSchemeModal({
  visible,
  schemeNumber,
  totalAmountPaid,
  acknowledged,
  onToggleAck,
  reason,
  onChangeReason,
  submitting,
  onClose,
  onConfirmCancel,
}: CancelSchemeModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View style={styles.headerLeft}>
              <AlertTriangle size={20} color={Colors.error} />
              <Text style={[styles.modalTitle, { color: Colors.error }]}>Cancel / Stop Scheme</Text>
            </View>
            <TouchableOpacity onPress={onClose} disabled={submitting}>
              <X size={20} color={Colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              If you discontinue the scheme before completing all required installments, you will receive only the amount you paid (₹{totalAmountPaid.toLocaleString('en-IN')}). You will not be eligible for accumulated gold weight or the 80% benefit paid by the showroom on your first installment.
            </Text>
          </View>

          <Text style={styles.metaNote}>
            Scheme: <Text style={{ fontWeight: '700' }}>{schemeNumber}</Text> • Status moves to Cancellation Requested (subject to Admin approval, 0% deductions).
          </Text>

          <TextInput
            style={styles.reasonInput}
            placeholder="Reason for cancellation (optional)"
            placeholderTextColor="#999"
            value={reason}
            onChangeText={onChangeReason}
          />

          <TouchableOpacity style={styles.ackRow} onPress={onToggleAck} activeOpacity={0.8}>
            {acknowledged ? (
              <CheckSquare size={20} color={Colors.error} />
            ) : (
              <Square size={20} color={Colors.textMuted} />
            )}
            <Text style={styles.ackText}>
              I acknowledge that I forfeit accumulated gold weight and the 80% showroom benefit, and request a refund of only my paid principal.
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.dangerBtn, (!acknowledged || submitting) && styles.disabled]}
            onPress={onConfirmCancel}
            disabled={!acknowledged || submitting}
          >
            {submitting ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.primaryBtnText}>Confirm Cancellation Request</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

interface ReceiptModalProps {
  visible: boolean;
  schemeNumber: string;
  installment: InstallmentRecord | null;
  onClose: () => void;
}

export function InstallmentReceiptModal({
  visible,
  schemeNumber,
  installment,
  onClose,
}: ReceiptModalProps) {
  if (!installment) return null;

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View style={styles.headerLeft}>
              <Receipt size={20} color={Colors.primary} />
              <Text style={styles.modalTitle}>Payment Receipt</Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <X size={20} color={Colors.text} />
            </TouchableOpacity>
          </View>

          <View style={styles.receiptBox}>
            <Text style={styles.receiptNo}>{installment.receiptNumber || 'VERIFIED'}</Text>
            <Text style={styles.receiptSub}>
              {schemeNumber} • Installment #{installment.installmentNumber} of 10
            </Text>

            <View style={styles.receiptRow}>
              <Text style={styles.receiptLabel}>Amount Paid</Text>
              <Text style={styles.receiptVal}>₹{installment.amount.toLocaleString('en-IN')}</Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.receiptLabel}>22K Rate (per 10 gm)</Text>
              <Text style={styles.receiptVal}>
                ₹{Math.round(installment.goldRatePer10Gm || 0).toLocaleString('en-IN')}
              </Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.receiptLabel}>Gold Weight Credited</Text>
              <Text style={[styles.receiptVal, { color: Colors.gold }]}>
                {installment.goldWeightGm.toFixed(3)} gm
              </Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.receiptLabel}>Payment Date</Text>
              <Text style={styles.receiptVal}>
                {installment.paidAt ? new Date(installment.paidAt).toLocaleDateString('en-IN') : '-'}
              </Text>
            </View>
            <View style={styles.receiptRow}>
              <Text style={styles.receiptLabel}>Method / Reference</Text>
              <Text style={styles.receiptVal}>
                {installment.paymentMode} ({installment.transactionRef || '-'})
              </Text>
            </View>
            <View style={[styles.receiptRow, { borderBottomWidth: 0 }]}>
              <Text style={styles.receiptLabel}>Recorded By</Text>
              <Text style={styles.receiptVal}>{installment.cashierName || 'Online'}</Text>
            </View>
          </View>

          <TouchableOpacity style={styles.primaryBtn} onPress={onClose}>
            <Text style={styles.primaryBtnText}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFF',
    borderRadius: 18,
    padding: 20,
    width: '100%',
    maxWidth: 400,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.primary,
  },
  razorpayBanner: {
    backgroundColor: Colors.primaryDark,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 14,
  },
  rzpBrand: {
    fontSize: 11,
    color: Colors.goldLight,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  rzpAmount: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFF',
    marginVertical: 4,
  },
  rzpMeta: {
    fontSize: 12,
    color: '#E5E7EB',
    fontWeight: '600',
  },
  rzpOrderId: {
    fontSize: 11,
    color: Colors.goldLight,
    marginTop: 4,
  },
  rzpHint: {
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 14,
  },
  modeSelectLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 8,
  },
  modeChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  modeChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modeChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  modeChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
  },
  modeChipTextActive: {
    color: '#FFF',
  },
  primaryBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 10,
  },
  primaryBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryDangerBtn: {
    marginTop: 10,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    alignItems: 'center',
  },
  secondaryDangerText: {
    color: Colors.error,
    fontSize: 12,
    fontWeight: '700',
  },
  warningBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  warningText: {
    fontSize: 12,
    color: '#991B1B',
    lineHeight: 18,
    fontWeight: '600',
  },
  metaNote: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginBottom: 10,
  },
  reasonInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: Colors.text,
    marginBottom: 12,
  },
  ackRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  ackText: {
    flex: 1,
    fontSize: 12,
    color: Colors.text,
    lineHeight: 17,
  },
  dangerBtn: {
    backgroundColor: Colors.error,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  disabled: {
    opacity: 0.5,
  },
  receiptBox: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
  },
  receiptNo: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.primary,
    textAlign: 'center',
  },
  receiptSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: 12,
  },
  receiptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  receiptLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  receiptVal: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
  },
});
