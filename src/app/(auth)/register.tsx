import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  User,
  MapPin,
  Mail,
  Calendar,
  Heart,
  CreditCard,
  Building2,
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { Colors, FontFamily } from '../../theme/colors';
import { useAuthStore } from '../../store/useAuthStore';
import { formatIndianPhone } from '../../utils/phone';
import {
  formatDisplayDate,
  validateCustomerForm,
  type MaritalStatusOption,
} from '../../utils/customerValidation';
import { DateSelectModal } from '../../components/DateSelectModal';

export default function CustomerRegisterScreen() {
  const router = useRouter();
  const { user, pendingPhone, savedPin, completeRegistration } = useAuthStore();

  const existingRealName =
    user?.fullName &&
    user.fullName !== 'SARA Royal Patron' &&
    user.fullName !== 'Walk-in Patron'
      ? user.fullName
      : '';

  const [fullName, setFullName] = useState(existingRealName);
  const [address, setAddress] = useState(user?.address || '');
  const [email, setEmail] = useState(user?.email || '');
  const [dateOfBirth, setDateOfBirth] = useState(user?.dob || '');
  const [maritalStatus, setMaritalStatus] = useState<MaritalStatusOption | ''>(
    user?.maritalStatus || '',
  );
  const [anniversaryDate, setAnniversaryDate] = useState(user?.anniversary || '');
  const [panNumber, setPanNumber] = useState(user?.panNumber || '');
  const [hasGst, setHasGst] = useState(Boolean(user?.hasGst || user?.gstNumber));
  const [gstNumber, setGstNumber] = useState(user?.gstNumber || '');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [activeDatePicker, setActiveDatePicker] = useState<'dob' | 'anniversary' | null>(null);

  const verifiedPhone = user?.phone || pendingPhone || '';

  const clearFieldError = (field: string) => {
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleSelectMaritalStatus = (status: MaritalStatusOption) => {
    setMaritalStatus(status);
    clearFieldError('maritalStatus');
    if (status === 'UNMARRIED') {
      setAnniversaryDate('');
    }
  };

  const handleToggleGst = (enabled: boolean) => {
    setHasGst(enabled);
    clearFieldError('gstNumber');
    if (!enabled) {
      setGstNumber('');
    }
  };

  const handleSubmit = async () => {
    const validationErrors = validateCustomerForm({
      fullName,
      address,
      email,
      dateOfBirth,
      maritalStatus,
      anniversaryDate,
      panNumber,
      hasGst,
      gstNumber,
    });

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      const firstError = Object.values(validationErrors)[0];
      Alert.alert('Please Check Details', firstError);
      return;
    }

    setSubmitting(true);
    const res = await completeRegistration({
      full_name: fullName.trim(),
      address: address.trim(),
      email: email.trim().toLowerCase(),
      date_of_birth: dateOfBirth || undefined,
      marital_status: maritalStatus || undefined,
      anniversary_date:
        maritalStatus === 'MARRIED' && anniversaryDate ? anniversaryDate : undefined,
      pan_number: panNumber.trim().toUpperCase(),
      has_gst: hasGst,
      gst_number: hasGst ? gstNumber.trim().toUpperCase() : '',
    });
    setSubmitting(false);

    if (!res.success) {
      Alert.alert('Registration Failed', res.error || 'Could not save your details.');
      return;
    }

    if (!res.hasPin) {
      router.replace('/(auth)/set-pin');
    } else if (savedPin) {
      router.replace('/(auth)/unlock');
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.stepBadge}>
              <CheckCircle2 size={13} color={Colors.goldLight} />
              <Text style={styles.stepBadgeText}>
                OTP VERIFIED {verifiedPhone ? `• ${formatIndianPhone(verifiedPhone)}` : ''}
              </Text>
            </View>
            <Text style={styles.title}>Patron Registration</Text>
            <Text style={styles.subtitle}>
              Complete your details for personalized showroom service, milestone offers, and GST-ready tax invoices.
            </Text>
          </View>

          {/* Form Card */}
          <View style={styles.card}>
            {/* Customer Name (Mandatory) */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                CUSTOMER NAME <Text style={styles.requiredMark}>*</Text>
              </Text>
              <View style={[styles.inputWrap, errors.fullName && styles.inputError]}>
                <User size={16} color={Colors.gold} style={styles.fieldIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Enter your full name"
                  placeholderTextColor="#78716C"
                  value={fullName}
                  onChangeText={(text) => {
                    setFullName(text);
                    clearFieldError('fullName');
                  }}
                />
              </View>
              {errors.fullName ? <Text style={styles.errorText}>{errors.fullName}</Text> : null}
            </View>

            {/* Address */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>ADDRESS</Text>
              <View style={[styles.inputWrap, styles.multilineWrap]}>
                <MapPin
                  size={16}
                  color={Colors.gold}
                  style={[styles.fieldIcon, { marginTop: 12 }]}
                />
                <TextInput
                  style={[styles.input, styles.multilineInput]}
                  placeholder="House/Flat No., Society, Street, City & Pincode"
                  placeholderTextColor="#78716C"
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  value={address}
                  onChangeText={setAddress}
                />
              </View>
            </View>

            {/* Email Address */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>EMAIL ADDRESS</Text>
              <View style={[styles.inputWrap, errors.email && styles.inputError]}>
                <Mail size={16} color={Colors.gold} style={styles.fieldIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="e.g. name@example.com"
                  placeholderTextColor="#78716C"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={email}
                  onChangeText={(text) => {
                    setEmail(text);
                    clearFieldError('email');
                  }}
                />
              </View>
              {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}
            </View>

            {/* Date of Birth */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>DATE OF BIRTH</Text>
              <TouchableOpacity
                style={styles.dateSelectBtn}
                onPress={() => setActiveDatePicker('dob')}
                activeOpacity={0.8}
              >
                <View style={styles.dateSelectLeft}>
                  <Calendar size={16} color={Colors.gold} />
                  <Text
                    style={[
                      styles.dateSelectText,
                      !dateOfBirth && styles.placeholderText,
                    ]}
                  >
                    {dateOfBirth ? formatDisplayDate(dateOfBirth) : 'Select Date of Birth'}
                  </Text>
                </View>
                {dateOfBirth ? (
                  <TouchableOpacity
                    onPress={() => setDateOfBirth('')}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <X size={16} color="#A8A29E" />
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.selectHint}>Select</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Marital Status */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>MARITAL STATUS</Text>
              <View style={styles.segmentRow}>
                {(['UNMARRIED', 'MARRIED'] as const).map((option) => {
                  const active = maritalStatus === option;
                  return (
                    <TouchableOpacity
                      key={option}
                      style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                      onPress={() => handleSelectMaritalStatus(option)}
                      activeOpacity={0.8}
                    >
                      <Heart
                        size={14}
                        color={active ? Colors.goldLight : '#78716C'}
                      />
                      <Text
                        style={[
                          styles.segmentBtnText,
                          active && styles.segmentBtnTextActive,
                        ]}
                      >
                        {option === 'MARRIED' ? 'Married' : 'Unmarried'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Anniversary Date (Conditional when Married) */}
            {maritalStatus === 'MARRIED' && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>ANNIVERSARY DATE</Text>
                <TouchableOpacity
                  style={styles.dateSelectBtn}
                  onPress={() => setActiveDatePicker('anniversary')}
                  activeOpacity={0.8}
                >
                  <View style={styles.dateSelectLeft}>
                    <Heart size={16} color={Colors.gold} />
                    <Text
                      style={[
                        styles.dateSelectText,
                        !anniversaryDate && styles.placeholderText,
                      ]}
                    >
                      {anniversaryDate
                        ? formatDisplayDate(anniversaryDate)
                        : 'Select Anniversary Date'}
                    </Text>
                  </View>
                  {anniversaryDate ? (
                    <TouchableOpacity
                      onPress={() => setAnniversaryDate('')}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <X size={16} color="#A8A29E" />
                    </TouchableOpacity>
                  ) : (
                    <Text style={styles.selectHint}>Select</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {/* PAN Card Number */}
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>PAN CARD NUMBER</Text>
              <View style={[styles.inputWrap, errors.panNumber && styles.inputError]}>
                <CreditCard size={16} color={Colors.gold} style={styles.fieldIcon} />
                <TextInput
                  style={[styles.input, styles.uppercaseInput]}
                  placeholder="e.g. ABCDE1234F"
                  placeholderTextColor="#78716C"
                  autoCapitalize="characters"
                  maxLength={10}
                  value={panNumber}
                  onChangeText={(text) => {
                    setPanNumber(text.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                    clearFieldError('panNumber');
                  }}
                />
              </View>
              {errors.panNumber ? <Text style={styles.errorText}>{errors.panNumber}</Text> : null}
            </View>

            {/* GST Option */}
            <View style={styles.gstBox}>
              <View style={styles.gstHeader}>
                <Building2 size={16} color={Colors.goldLight} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.gstTitle}>Do you have a GST Number?</Text>
                  <Text style={styles.gstSub}>
                    Add your GSTIN to receive GST-compliant invoices and claim GST return / input tax credit benefits.
                  </Text>
                </View>
              </View>

              <View style={styles.segmentRow}>
                <TouchableOpacity
                  style={[styles.segmentBtn, !hasGst && styles.segmentBtnActive]}
                  onPress={() => handleToggleGst(false)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.segmentBtnText, !hasGst && styles.segmentBtnTextActive]}>
                    No GST
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.segmentBtn, hasGst && styles.segmentBtnActive]}
                  onPress={() => handleToggleGst(true)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.segmentBtnText, hasGst && styles.segmentBtnTextActive]}>
                    Yes, Add GST Number
                  </Text>
                </TouchableOpacity>
              </View>

              {hasGst && (
                <View style={{ marginTop: 12 }}>
                  <Text style={styles.label}>
                    GST NUMBER (GSTIN) <Text style={styles.requiredMark}>*</Text>
                  </Text>
                  <View style={[styles.inputWrap, errors.gstNumber && styles.inputError]}>
                    <Building2 size={16} color={Colors.gold} style={styles.fieldIcon} />
                    <TextInput
                      style={[styles.input, styles.uppercaseInput]}
                      placeholder="e.g. 24ABCDE1234F1Z5"
                      placeholderTextColor="#78716C"
                      autoCapitalize="characters"
                      maxLength={15}
                      value={gstNumber}
                      onChangeText={(text) => {
                        setGstNumber(text.toUpperCase().replace(/[^A-Z0-9]/g, ''));
                        clearFieldError('gstNumber');
                      }}
                    />
                  </View>
                  {errors.gstNumber ? (
                    <Text style={styles.errorText}>{errors.gstNumber}</Text>
                  ) : null}
                </View>
              )}
            </View>

            {/* Submit Button */}
            <TouchableOpacity
              style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
              onPress={handleSubmit}
              disabled={submitting}
              activeOpacity={0.85}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#1A1205" />
              ) : (
                <>
                  <Text style={styles.submitBtnText}>Save & Continue</Text>
                  <ArrowRight size={18} color="#1A1205" />
                </>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.footerNote}>
            <ShieldCheck size={14} color={Colors.gold} />
            <Text style={styles.footerText}>
              Your personal, PAN & GST details are encrypted and used only for billing & statutory compliance.
            </Text>
          </View>
        </View>
      </ScrollView>

      <DateSelectModal
        visible={activeDatePicker === 'dob'}
        title="Select Date of Birth"
        value={dateOfBirth}
        defaultYear={1995}
        variant="dark"
        onConfirm={(iso) => setDateOfBirth(iso)}
        onClear={() => setDateOfBirth('')}
        onClose={() => setActiveDatePicker(null)}
      />

      <DateSelectModal
        visible={activeDatePicker === 'anniversary'}
        title="Select Anniversary Date"
        value={anniversaryDate}
        defaultYear={2020}
        variant="dark"
        onConfirm={(iso) => setAnniversaryDate(iso)}
        onClear={() => setAnniversaryDate('')}
        onClose={() => setActiveDatePicker(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D0C0A',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 52,
    paddingBottom: 36,
  },
  content: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: 20,
  },
  stepBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(208, 155, 43, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(208, 155, 43, 0.35)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 12,
  },
  stepBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.goldLight,
    letterSpacing: 0.6,
  },
  title: {
    fontFamily: FontFamily.bold,
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 13.5,
    color: '#A8A29E',
    textAlign: 'center',
    lineHeight: 19,
  },
  card: {
    backgroundColor: '#161412',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#2E2822',
  },
  fieldGroup: {
    marginBottom: 15,
  },
  label: {
    fontFamily: FontFamily.semibold,
    fontSize: 11.5,
    fontWeight: '700',
    color: '#D6D3D1',
    letterSpacing: 0.6,
    marginBottom: 7,
  },
  requiredMark: {
    color: '#F59E0B',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0D0C0A',
    borderWidth: 1,
    borderColor: '#38322B',
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  multilineWrap: {
    alignItems: 'flex-start',
    minHeight: 84,
  },
  inputError: {
    borderColor: '#EF4444',
  },
  fieldIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: '#FFFFFF',
    paddingVertical: 10,
  },
  multilineInput: {
    minHeight: 76,
    paddingTop: 10,
  },
  uppercaseInput: {
    letterSpacing: 1,
    fontWeight: '600',
  },
  dateSelectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0D0C0A',
    borderWidth: 1,
    borderColor: '#38322B',
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 46,
  },
  dateSelectLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dateSelectText: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: '#FFFFFF',
  },
  placeholderText: {
    color: '#78716C',
  },
  selectHint: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.goldLight,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 10,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#0D0C0A',
    borderWidth: 1,
    borderColor: '#38322B',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 10,
  },
  segmentBtnActive: {
    backgroundColor: 'rgba(208, 155, 43, 0.16)',
    borderColor: Colors.gold,
  },
  segmentBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#A8A29E',
  },
  segmentBtnTextActive: {
    color: Colors.goldLight,
    fontWeight: '700',
  },
  gstBox: {
    backgroundColor: '#12100E',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2E2822',
    marginBottom: 18,
  },
  gstHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 12,
  },
  gstTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  gstSub: {
    fontSize: 11.5,
    color: '#A8A29E',
    lineHeight: 16,
  },
  errorText: {
    color: '#F87171',
    fontSize: 12,
    marginTop: 5,
  },
  submitBtn: {
    backgroundColor: Colors.gold,
    borderRadius: 14,
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: 15,
    fontWeight: '800',
    color: '#1A1205',
  },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 16,
    paddingHorizontal: 8,
  },
  footerText: {
    fontSize: 11.5,
    color: '#78716C',
    flex: 1,
    lineHeight: 16,
  },
});
