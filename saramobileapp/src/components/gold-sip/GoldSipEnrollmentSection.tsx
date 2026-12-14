import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Modal,
  Pressable,
} from 'react-native';
import { Colors } from '../../theme/colors';
import {
  ShieldCheck,
  Building2,
  CheckSquare,
  Square,
  CheckCircle2,
  Lock,
  ChevronDown,
  Check,
} from 'lucide-react-native';
import { BranchItem, SchemeConfig } from '../../services/schemesApi';

interface GoldSipEnrollmentSectionProps {
  config: SchemeConfig | null;
  branches: BranchItem[];
  selectedBranchId: string;
  onSelectBranch: (id: string) => void;
  selectedAmount: number;
  onSelectAmount: (amount: number) => void;
  termsAccepted: boolean;
  onToggleTerms: () => void;
  enrolling: boolean;
  isAuthenticated: boolean;
  onSubmitEnroll: () => void;
  hasExistingSchemes: boolean;
  onCloseForm?: () => void;
}

export function GoldSipEnrollmentSection({
  config,
  branches,
  selectedBranchId,
  onSelectBranch,
  selectedAmount,
  onSelectAmount,
  termsAccepted,
  onToggleTerms,
  enrolling,
  isAuthenticated,
  onSubmitEnroll,
  hasExistingSchemes,
  onCloseForm,
}: GoldSipEnrollmentSectionProps) {
  const allowedAmounts =
    config?.allowedAmounts || Array.from({ length: 20 }, (_, idx) => (idx + 1) * 1000);
  const duration = config?.durationMonths || 10;
  const bonusPct = config?.maturityBonusPercentage || 80;
  const totalPayable = selectedAmount * duration;
  const bonusAmount = Math.round((selectedAmount * bonusPct) / 100);
  const [branchPickerOpen, setBranchPickerOpen] = useState(false);
  const selectedBranch = branches.find((b) => b.id === selectedBranchId) || null;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerTitleWrap}>
          <ShieldCheck size={20} color={Colors.primary} />
          <Text style={styles.cardTitle}>
            {hasExistingSchemes ? 'Open Another Gold SIP' : 'Start Your Gold SIP'}
          </Text>
        </View>
        {hasExistingSchemes && onCloseForm && (
          <TouchableOpacity onPress={onCloseForm} style={styles.cancelLinkBtn}>
            <Text style={styles.cancelLinkText}>Close</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Branch Selection */}
      <Text style={styles.label}>1. Select Preferred Showroom Branch</Text>
      <TouchableOpacity
        style={styles.dropdownField}
        onPress={() => setBranchPickerOpen(true)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`Showroom branch: ${selectedBranch ? selectedBranch.name : 'not selected'}. Tap to change.`}
      >
        <Building2 size={16} color={Colors.primary} />
        <View style={styles.dropdownTextWrap}>
          <Text style={selectedBranch ? styles.dropdownValue : styles.dropdownPlaceholder} numberOfLines={1}>
            {selectedBranch ? `${selectedBranch.name} (${selectedBranch.code})` : 'Select a showroom branch'}
          </Text>
          {selectedBranch?.city ? <Text style={styles.dropdownSub}>{selectedBranch.city}</Text> : null}
        </View>
        <ChevronDown size={18} color={Colors.textSecondary} />
      </TouchableOpacity>

      <Modal
        visible={branchPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setBranchPickerOpen(false)}
      >
        <Pressable style={styles.pickerBackdrop} onPress={() => setBranchPickerOpen(false)}>
          <Pressable style={styles.pickerSheet} onPress={() => undefined}>
            <Text style={styles.pickerTitle}>Select Preferred Showroom Branch</Text>
            <ScrollView style={styles.pickerList}>
              {branches.map((branch) => {
                const selected = branch.id === selectedBranchId;
                return (
                  <TouchableOpacity
                    key={branch.id}
                    style={[styles.pickerRow, selected && styles.pickerRowSelected]}
                    onPress={() => {
                      onSelectBranch(branch.id);
                      setBranchPickerOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                  >
                    <View style={styles.dropdownTextWrap}>
                      <Text style={[styles.pickerRowText, selected && styles.pickerRowTextSelected]}>
                        {branch.name} ({branch.code})
                      </Text>
                      {branch.city ? <Text style={styles.dropdownSub}>{branch.city}</Text> : null}
                    </View>
                    {selected && <Check size={18} color={Colors.primary} />}
                  </TouchableOpacity>
                );
              })}
              {branches.length === 0 && <Text style={styles.dropdownPlaceholder}>No showrooms available right now.</Text>}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Predefined Amounts Only (No Free-Text Input) */}
      <Text style={styles.label}>
        2. Choose Monthly Installment (Predefined Options: ₹{(config?.minInstallment || 1000).toLocaleString('en-IN')} – ₹{(config?.maxInstallment || 20000).toLocaleString('en-IN')})
      </Text>
      <View style={styles.amountsGrid}>
        {allowedAmounts.map((amt) => {
          const selected = amt === selectedAmount;
          return (
            <TouchableOpacity
              key={amt}
              style={[styles.amountChip, selected && styles.amountChipSelected]}
              onPress={() => onSelectAmount(amt)}
              activeOpacity={0.8}
            >
              <Text style={[styles.amountChipText, selected && styles.amountChipTextSelected]}>
                ₹{amt.toLocaleString('en-IN')}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Pre-Enrollment Confirmation Summary */}
      <View style={styles.summaryBox}>
        <Text style={styles.summaryTitle}>Enrollment Confirmation Summary</Text>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Monthly Installment</Text>
          <Text style={styles.rowVal}>₹{selectedAmount.toLocaleString('en-IN')}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Number of Customer Installments</Text>
          <Text style={styles.rowVal}>{duration} Months</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Total Payable by Customer</Text>
          <Text style={styles.rowVal}>₹{totalPayable.toLocaleString('en-IN')}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Payment Window</Text>
          <Text style={styles.rowVal}>Same date every month (5-day window)</Text>
        </View>
        <View style={styles.row}>
          <Text style={[styles.rowLabel, styles.bonusText]}>{bonusPct}% Showroom-Paid Benefit</Text>
          <Text style={[styles.rowVal, styles.bonusText]}>+₹{bonusAmount.toLocaleString('en-IN')}</Text>
        </View>

        <View style={styles.policyNoteBox}>
          <Lock size={13} color={Colors.primary} />
          <Text style={styles.policyNoteText}>
            Amount locks after the 1st payment. Your 1st payment date becomes your monthly date (e.g. 12th): each installment opens on that date and should be paid within 5 days. A missed installment can still be paid later. Discontinuing early refunds only the principal paid—accumulated gold weight and the {bonusPct}% benefit do not apply. At the end of the scheme, you can buy your gold at any SARA Gandevikar Jewellers branch.
          </Text>
        </View>
      </View>

      {/* Required Terms Checkbox */}
      <TouchableOpacity
        style={styles.checkboxRow}
        onPress={onToggleTerms}
        activeOpacity={0.8}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: termsAccepted }}
      >
        {termsAccepted ? (
          <CheckSquare size={20} color={Colors.primary} />
        ) : (
          <Square size={20} color={Colors.textMuted} />
        )}
        <Text style={styles.checkboxText}>
          I have read and accept the Sara Suvarna Samruddhi Gold SIP terms ({config?.termsVersion || 'v1.0'}) and cancellation conditions.
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.enrollBtn, enrolling && styles.btnDisabled]}
        onPress={onSubmitEnroll}
        disabled={enrolling}
        activeOpacity={0.88}
      >
        {enrolling ? (
          <ActivityIndicator color="#FFF" />
        ) : (
          <>
            <CheckCircle2 size={18} color="#FFF" />
            <Text style={styles.enrollBtnText}>
              {isAuthenticated ? 'Enroll & Pay 1st Installment' : 'Enroll in Scheme Now'}
            </Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
    marginBottom: 20,
    elevation: 3,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.primary,
  },
  cancelLinkBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  cancelLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 8,
  },
  chipsScroll: {
    marginBottom: 16,
  },
  dropdownField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: Colors.surface,
    marginBottom: 16,
  },
  dropdownTextWrap: { flex: 1 },
  dropdownValue: { fontSize: 14, fontWeight: '600', color: Colors.text },
  dropdownPlaceholder: { fontSize: 14, color: Colors.textMuted },
  dropdownSub: { fontSize: 11.5, color: Colors.textSecondary, marginTop: 2 },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'center',
    padding: 24,
  },
  pickerSheet: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    paddingVertical: 14,
    maxHeight: '70%',
  },
  pickerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.primaryDark,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  pickerList: { paddingHorizontal: 8 },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 12,
    borderRadius: 10,
  },
  pickerRowSelected: { backgroundColor: Colors.primaryMuted },
  pickerRowText: { fontSize: 14, color: Colors.text, fontWeight: '600' },
  pickerRowTextSelected: { color: Colors.primary },
  branchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#F5F5F5',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  branchChipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  branchChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.text,
  },
  branchChipTextSelected: {
    color: '#FFF',
  },
  amountsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  amountChip: {
    minWidth: '22%',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#F5F5F5',
    borderWidth: 1,
    borderColor: '#E0E0E0',
    alignItems: 'center',
  },
  amountChipSelected: {
    backgroundColor: Colors.gold,
    borderColor: Colors.gold,
  },
  amountChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
  },
  amountChipTextSelected: {
    color: '#FFF',
  },
  summaryBox: {
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
    marginBottom: 14,
  },
  summaryTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primary,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    gap: 8,
  },
  rowLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
    flex: 1,
  },
  rowVal: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
    textAlign: 'right',
  },
  bonusText: {
    color: Colors.success,
    fontWeight: '800',
  },
  policyNoteBox: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  policyNoteText: {
    flex: 1,
    fontSize: 11,
    color: Colors.textSecondary,
    lineHeight: 16,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 16,
  },
  checkboxText: {
    flex: 1,
    fontSize: 12,
    color: Colors.text,
    lineHeight: 17,
  },
  enrollBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 10,
    gap: 8,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  enrollBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
