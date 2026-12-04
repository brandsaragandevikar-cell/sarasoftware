import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ArrowLeft, CheckCircle2, RotateCcw, ShieldAlert } from 'lucide-react-native';
import { Colors, FontFamily } from '../../theme/colors';
import { useAuthStore } from '../../store/useAuthStore';
import { formatIndianPhone } from '../../utils/phone';

export default function VerifyOtpScreen() {
  const router = useRouter();
  const { pendingPhone, verifyOtp, sendOtp, savedPin } = useAuthStore();
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [timer, setTimer] = useState(30);
  const [errorMsg, setErrorMsg] = useState('');
  const inputRefs = useRef<(TextInput | null)[]>([]);

  useEffect(() => {
    if (timer > 0) {
      const interval = setInterval(() => setTimer((t) => t - 1), 1000);
      return () => clearInterval(interval);
    }
  }, [timer]);

  const handleChange = (text: string, index: number) => {
    setErrorMsg('');
    const newOtp = [...otp];
    newOtp[index] = text.slice(-1);
    setOtp(newOtp);

    // Auto-advance to next box
    if (text && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    // Auto-submit if all 6 filled
    if (newOtp.every((digit) => digit !== '') && text) {
      handleVerify(newOtp.join(''));
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleVerify = async (fullOtpString?: string) => {
    const fullOtp = fullOtpString || otp.join('');
    if (fullOtp.length < 6) {
      setErrorMsg('Please enter the complete 6-digit verification code.');
      return;
    }

    const res = await verifyOtp(fullOtp);
    if (res.success) {
      if (!res.registrationCompleted) {
        router.replace('/(auth)/register');
      } else if (res.hasPin && savedPin) {
        router.replace('/(auth)/unlock');
      } else if (res.hasPin) {
        // Returning customer verified via OTP on a new device / fresh install
        router.replace('/(tabs)');
      } else {
        // First-time customer or store-created patron without MPIN yet
        router.replace('/(auth)/set-pin');
      }
    } else {
      setErrorMsg(res.error || 'Invalid OTP. Please enter 123456 or request a new code.');
    }
  };

  const handleResend = async () => {
    if (pendingPhone) {
      await sendOtp(pendingPhone);
      setTimer(30);
      setOtp(['', '', '', '', '', '']);
      setErrorMsg('');
      Alert.alert('Code Resent', 'A new 6-digit code has been sent. Use 123456 for demo.');
      inputRefs.current[0]?.focus();
    }
  };

  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.container}
      >
        <View style={styles.content}>
          {/* Back Button */}
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => router.back()}
            accessibilityRole="button"
          >
            <ArrowLeft size={20} color="#EAE5D9" />
          </TouchableOpacity>

          {/* Heading */}
          <View style={styles.header}>
            <Text style={styles.title}>Verify Your Mobile</Text>
            <Text style={styles.subtitle}>
              We sent a 6-digit code to{' '}
              <Text style={styles.phoneHighlight}>
                {formatIndianPhone(pendingPhone || '+919898045120')}
              </Text>
            </Text>
          </View>

          {/* 6-Digit OTP Boxes */}
          <View style={styles.otpRow}>
            {otp.map((digit, index) => (
              <TextInput
                key={index}
                ref={(ref) => {
                  inputRefs.current[index] = ref;
                }}
                style={[
                  styles.otpBox,
                  digit ? styles.otpBoxFilled : null,
                  errorMsg ? styles.otpBoxError : null,
                ]}
                keyboardType="number-pad"
                maxLength={1}
                value={digit}
                onChangeText={(text) => handleChange(text, index)}
                onKeyPress={(e) => handleKeyPress(e, index)}
                autoFocus={index === 0}
              />
            ))}
          </View>

          {/* Error Message */}
          {errorMsg ? (
            <View style={styles.errorRow}>
              <ShieldAlert size={14} color="#EF4444" />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          {/* Verify Button */}
          <TouchableOpacity
            style={styles.verifyBtn}
            onPress={() => handleVerify()}
            activeOpacity={0.8}
          >
            <Text style={styles.verifyBtnText}>Verify & Proceed</Text>
            <CheckCircle2 size={18} color="#FFFFFF" />
          </TouchableOpacity>

          {/* Resend Timer */}
          <View style={styles.resendRow}>
            {timer > 0 ? (
              <Text style={styles.timerText}>
                Resend code in <Text style={styles.timerHighlight}>{timer}s</Text>
              </Text>
            ) : (
              <TouchableOpacity
                onPress={handleResend}
                style={styles.resendBtn}
                accessibilityRole="button"
              >
                <RotateCcw size={14} color={Colors.goldLight} />
                <Text style={styles.resendBtnText}>Resend Code</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Demo Helper */}
          <View style={styles.hintCard}>
            <Text style={styles.hintText}>
              💡 Demo Mode: Enter <Text style={styles.hintBold}>123456</Text> to verify instantly.
            </Text>
          </View>
        </View>
      </KeyboardAvoidingView>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D0C0A',
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  backBtn: {
    position: 'absolute',
    top: 50,
    left: 24,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1C1917',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#2E2924',
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  title: {
    fontFamily: FontFamily.bold,
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: FontFamily.regular,
    color: '#A8A29E',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  phoneHighlight: {
    color: Colors.goldLight,
    fontWeight: '600',
  },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  otpBox: {
    width: 48,
    height: 54,
    borderRadius: 12,
    backgroundColor: '#181614',
    borderWidth: 1,
    borderColor: '#38322B',
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  otpBoxFilled: {
    borderColor: Colors.gold,
    backgroundColor: 'rgba(208, 155, 43, 0.1)',
  },
  otpBoxError: {
    borderColor: '#EF4444',
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 16,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 12,
  },
  verifyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 12,
    marginBottom: 20,
  },
  verifyBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  resendRow: {
    alignItems: 'center',
    marginBottom: 24,
  },
  timerText: {
    color: '#78716C',
    fontSize: 12,
  },
  timerHighlight: {
    color: Colors.goldLight,
    fontWeight: '700',
  },
  resendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  resendBtnText: {
    color: Colors.goldLight,
    fontSize: 13,
    fontWeight: '600',
  },
  hintCard: {
    backgroundColor: 'rgba(208, 155, 43, 0.08)',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(208, 155, 43, 0.2)',
    alignItems: 'center',
  },
  hintText: {
    color: '#BDB5A8',
    fontSize: 11,
  },
  hintBold: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
