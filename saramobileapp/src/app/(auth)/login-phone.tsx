import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Image,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
  Alert,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Phone, ArrowRight, ShieldCheck, Sparkles, Briefcase, Lock, UserCheck, X } from 'lucide-react-native';
import { Colors, FontFamily } from '../../theme/colors';
import { useAuthStore } from '../../store/useAuthStore';
import {
  extractIndian10Digits,
  INDIAN_MOBILE_ERROR,
  isValidIndianMobile,
  normalizeIndianPhone,
  sanitizeLocal10Input,
} from '../../utils/phone';

export default function LoginPhoneScreen() {
  const router = useRouter();
  const sendOtp = useAuthStore((s) => s.sendOtp);
  const loginStaff = useAuthStore((s) => s.loginStaff);

  const [authMode, setAuthMode] = useState<'CUSTOMER' | 'STAFF'>('CUSTOMER');

  // Customer State
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);

  // Staff State
  const [staffIdentifier, setStaffIdentifier] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffLoading, setStaffLoading] = useState(false);

  const handleSendOtp = async () => {
    const local10 = extractIndian10Digits(phone);
    if (!local10) {
      Alert.alert('Invalid Number', INDIAN_MOBILE_ERROR);
      return;
    }

    setLoading(true);
    const result = await sendOtp(normalizeIndianPhone(local10));
    setLoading(false);
    if (result.success) {
      router.push('/(auth)/verify-otp');
    } else {
      Alert.alert('OTP Error', result.error || 'Could not send OTP. Please try again.');
    }
  };

  const handleStaffLogin = async () => {
    if (!staffIdentifier.trim() || !staffPassword.trim()) {
      Alert.alert('Required Fields', 'Please enter your Mobile Number / Email and Password.');
      return;
    }

    const rawIdentifier = staffIdentifier.trim();
    const resolvedIdentifier =
      !rawIdentifier.includes('@') && isValidIndianMobile(rawIdentifier)
        ? normalizeIndianPhone(rawIdentifier)
        : rawIdentifier;

    setStaffLoading(true);
    const res = await loginStaff(resolvedIdentifier, staffPassword.trim());
    setStaffLoading(false);

    if (res.success) {
      router.replace('/(tabs)');
    } else {
      Alert.alert('Staff Login Failed', res.error || 'Invalid credentials. Please try again.');
    }
  };

  const fillStaffDemo = (email: string) => {
    setStaffIdentifier(email);
    setStaffPassword('admin123');
  };

  const handleClose = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.container}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {/* Background Ambient Glow */}
          <View style={styles.glowTop} />

          {/* Top-Right Close Button */}
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={handleClose}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Close sign in"
          >
            <X size={20} color="#E7E5E4" />
          </TouchableOpacity>

          <View style={styles.content}>
            {/* Top Brand Logo */}
            <View style={styles.brandHeader}>
              <Image
                source={require('../../../assets/images/sara-logo-3.png')}
                style={styles.logo}
                resizeMode="contain"
              />
              <View style={styles.taglineBadge}>
                <Sparkles size={11} color={Colors.gold} />
                <Text style={styles.taglineText}>ROYAL HERITAGE JEWELLERY</Text>
              </View>
            </View>

            {/* Dual Login Mode Segmented Switcher */}
            <View style={styles.modeSwitchWrap}>
              <TouchableOpacity
                style={[styles.modeTab, authMode === 'CUSTOMER' && styles.modeTabActive]}
                onPress={() => setAuthMode('CUSTOMER')}
                activeOpacity={0.8}
              >
                <Sparkles size={14} color={authMode === 'CUSTOMER' ? Colors.gold : Colors.textMuted} />
                <Text style={[styles.modeTabText, authMode === 'CUSTOMER' && styles.modeTabTextActive]}>
                  Patron Sign In
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modeTab, authMode === 'STAFF' && styles.modeTabActive]}
                onPress={() => setAuthMode('STAFF')}
                activeOpacity={0.8}
              >
                <Briefcase size={14} color={authMode === 'STAFF' ? Colors.gold : Colors.textMuted} />
                <Text style={[styles.modeTabText, authMode === 'STAFF' && styles.modeTabTextActive]}>
                  Staff / Store Login
                </Text>
              </TouchableOpacity>
            </View>

            {/* Customer Mode View */}
            {authMode === 'CUSTOMER' ? (
              <>
                <View style={styles.titleSection}>
                  <Text style={styles.title}>Exclusive Patron Sign In</Text>
                  <Text style={styles.subtitle}>
                    Enter your mobile number to receive a 6-digit OTP for first-time royal onboarding.
                  </Text>
                </View>

                <View style={styles.inputCard}>
                  <Text style={styles.inputLabel}>MOBILE NUMBER</Text>
                  <View style={styles.phoneInputRow}>
                    <View style={styles.countryCodeBadge}>
                      <Text style={styles.countryCodeText}>🇮🇳 +91</Text>
                    </View>
                    <TextInput
                      style={styles.phoneInput}
                      placeholder="98980 45120"
                      placeholderTextColor={Colors.textMuted}
                      keyboardType="phone-pad"
                      value={phone}
                      onChangeText={(text) => setPhone(sanitizeLocal10Input(text))}
                    />
                    <Phone size={18} color={Colors.textMuted} style={styles.phoneIcon} />
                  </View>

                  <TouchableOpacity
                    style={[
                      styles.continueBtn,
                      extractIndian10Digits(phone) !== null && styles.continueBtnActive,
                    ]}
                    onPress={handleSendOtp}
                    disabled={loading || extractIndian10Digits(phone) === null}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.continueBtnText}>
                      {loading ? 'Sending OTP...' : 'Send OTP'}
                    </Text>
                    <ArrowRight size={18} color="#FFFFFF" />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.guestBtn}
                    onPress={() => router.replace('/(tabs)')}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.guestBtnText}>Explore Catalogue as Guest →</Text>
                  </TouchableOpacity>

                  <View style={styles.demoBox}>
                    <Text style={styles.demoTitle}>💡 Demo Mode Active</Text>
                    <Text style={styles.demoText}>
                      Verification OTP for testing is pre-configured as:{' '}
                      <Text style={styles.demoHighlight}>123456</Text>
                    </Text>
                  </View>
                </View>
              </>
            ) : (
              /* Staff Mode View */
              <>
                <View style={styles.titleSection}>
                  <Text style={styles.title}>Store Staff Portal</Text>
                  <Text style={styles.subtitle}>
                    Access Sales Executive workstation, Cashier POS counter, or Manager dashboard.
                  </Text>
                </View>

                <View style={styles.inputCard}>
                  <Text style={styles.inputLabel}>MOBILE NUMBER OR EMAIL</Text>
                  <View style={styles.staffInputWrap}>
                    <TextInput
                      style={styles.staffInput}
                      placeholder="e.g. +91 98980 45120 or sales@sara.com"
                      placeholderTextColor={Colors.textMuted}
                      autoCapitalize="none"
                      keyboardType="default"
                      value={staffIdentifier}
                      onChangeText={setStaffIdentifier}
                    />
                  </View>

                  <Text style={[styles.inputLabel, { marginTop: 14 }]}>PASSWORD</Text>
                  <View style={styles.staffInputWrap}>
                    <TextInput
                      style={styles.staffInput}
                      placeholder="Enter staff password"
                      placeholderTextColor={Colors.textMuted}
                      secureTextEntry
                      value={staffPassword}
                      onChangeText={setStaffPassword}
                    />
                    <Lock size={16} color={Colors.textMuted} style={{ marginRight: 12 }} />
                  </View>

                  <TouchableOpacity
                    style={[
                      styles.continueBtn,
                      styles.continueBtnActive,
                      { marginTop: 18 },
                    ]}
                    onPress={handleStaffLogin}
                    disabled={staffLoading}
                    activeOpacity={0.8}
                  >
                    <UserCheck size={18} color="#FFFFFF" />
                    <Text style={styles.continueBtnText}>
                      {staffLoading ? 'Authenticating...' : 'Sign In as Staff'}
                    </Text>
                  </TouchableOpacity>

                  {/* Quick Staff Demo Account Pickers */}
                  <View style={{ marginTop: 16 }}>
                    <Text style={styles.quickDemoLabel}>QUICK DEMO ROLES (Click to fill):</Text>
                    <View style={styles.demoChipsRow}>
                      <TouchableOpacity
                        style={styles.demoChip}
                        onPress={() => fillStaffDemo('sales@sara.com')}
                      >
                        <Text style={styles.demoChipText}>👔 Sales Exec</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.demoChip}
                        onPress={() => fillStaffDemo('cashier@sara.com')}
                      >
                        <Text style={styles.demoChipText}>💳 Cashier</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.demoChip}
                        onPress={() => fillStaffDemo('manager@sara.com')}
                      >
                        <Text style={styles.demoChipText}>🏢 Manager</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              </>
            )}

            {/* Trust Footer */}
            <View style={styles.footerNote}>
              <ShieldCheck size={14} color={Colors.secondary} />
              <Text style={styles.footerText}>
                256-bit encrypted secure bullion banking authentication
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D0C0A',
  },
  scrollContent: {
    flexGrow: 1,
  },
  glowTop: {
    position: 'absolute',
    top: -80,
    alignSelf: 'center',
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(208, 155, 43, 0.12)',
  },
  closeBtn: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 52 : 36,
    right: 20,
    zIndex: 20,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(208, 155, 43, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    paddingHorizontal: 22,
    paddingTop: 45,
    paddingBottom: 24,
    justifyContent: 'center',
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  logo: {
    width: 140,
    height: 52,
    marginBottom: 8,
  },
  taglineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(208, 155, 43, 0.08)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(208, 155, 43, 0.25)',
  },
  taglineText: {
    color: Colors.gold,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  modeSwitchWrap: {
    flexDirection: 'row',
    backgroundColor: '#1A1815',
    borderRadius: 12,
    padding: 4,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#2D2820',
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 9,
  },
  modeTabActive: {
    backgroundColor: '#2D261A',
    borderWidth: 1,
    borderColor: 'rgba(208, 155, 43, 0.4)',
  },
  modeTabText: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  modeTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  titleSection: {
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    marginBottom: 6,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: '#A8A29E',
    lineHeight: 20,
  },
  inputCard: {
    backgroundColor: '#161412',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#26221D',
    marginBottom: 20,
  },
  inputLabel: {
    fontFamily: FontFamily.semibold,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.goldLight,
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F0E0C',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#38322B',
    marginBottom: 16,
    overflow: 'hidden',
    height: 42,
  },
  countryCodeBadge: {
    paddingHorizontal: 12,
    height: '100%',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: '#38322B',
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
  },
  countryCodeText: {
    fontFamily: FontFamily.semibold,
    color: '#EAE5D9',
    fontSize: 14,
    fontWeight: '600',
  },
  phoneInput: {
    flex: 1,
    fontFamily: FontFamily.medium,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '500',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  phoneIcon: {
    marginRight: 14,
  },
  staffInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F0E0C',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#38322B',
    paddingHorizontal: 12,
    height: 42,
  },
  staffInput: {
    flex: 1,
    fontFamily: FontFamily.regular,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '400',
    paddingVertical: 8,
  },
  continueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#4A3B2C',
    height: 42,
    borderRadius: 10,
  },
  continueBtnActive: {
    backgroundColor: Colors.primary,
  },
  continueBtnText: {
    fontFamily: FontFamily.semibold,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  guestBtn: {
    marginTop: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  guestBtnText: {
    color: Colors.gold,
    fontSize: 12.5,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  demoBox: {
    marginTop: 14,
    backgroundColor: 'rgba(208, 155, 43, 0.08)',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(208, 155, 43, 0.2)',
  },
  demoTitle: {
    color: Colors.gold,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 2,
  },
  demoText: {
    color: '#D6D3D1',
    fontSize: 11,
    lineHeight: 16,
  },
  demoHighlight: {
    color: '#FFFFFF',
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  quickDemoLabel: {
    color: Colors.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  demoChipsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  demoChip: {
    flex: 1,
    backgroundColor: '#201D19',
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#38322B',
  },
  demoChipText: {
    color: '#EAE5D9',
    fontSize: 11,
    fontWeight: '600',
  },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  footerText: {
    color: '#78716C',
    fontSize: 10.5,
    fontWeight: '500',
  },
});
