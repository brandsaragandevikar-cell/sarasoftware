import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as LocalAuthentication from 'expo-local-authentication';
import { Fingerprint, Delete, ShieldCheck, Lock } from 'lucide-react-native';
import { Colors, FontFamily } from '../../theme/colors';
import { useAuthStore } from '../../store/useAuthStore';

export default function UnlockScreen() {
  const router = useRouter();
  const {
    user,
    verifyPin,
    unlockWithBiometric,
    biometricEnabled,
    resetAccount,
  } = useAuthStore();

  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [hasBiometrics, setHasBiometrics] = useState(false);

  const handleBiometricAuth = useCallback(async () => {
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock SARA Royal Jewellery',
        fallbackLabel: 'Use 4-digit PIN',
        cancelLabel: 'Cancel',
      });

      if (result.success) {
        unlockWithBiometric();
        router.replace('/(tabs)');
      }
    } catch {
      // Fall back to PIN entry
    }
  }, [router, unlockWithBiometric]);

  useEffect(() => {
    let active = true;
    const checkBiometrics = async () => {
      try {
        const compatible = await LocalAuthentication.hasHardwareAsync();
        const enrolled = await LocalAuthentication.isEnrolledAsync();
        const available = Boolean(compatible && enrolled);
        if (!active) return;
        setHasBiometrics(available);

        if (available && biometricEnabled) {
          void handleBiometricAuth();
        }
      } catch {
        if (active) setHasBiometrics(false);
      }
    };
    void checkBiometrics();
    return () => {
      active = false;
    };
  }, [biometricEnabled, handleBiometricAuth]);

  const handleKeyPress = (num: string) => {
    setErrorMsg('');
    if (pin.length >= 4) return;

    const nextPin = pin + num;
    setPin(nextPin);

    if (nextPin.length === 4) {
      setTimeout(async () => {
        const isValid = await verifyPin(nextPin);
        if (isValid) {
          router.replace('/(tabs)');
        } else {
          setErrorMsg('Incorrect PIN. Please try again.');
          setPin('');
        }
      }, 150);
    }
  };

  const handleDelete = () => {
    setErrorMsg('');
    setPin((prev) => prev.slice(0, -1));
  };

  const handleForgotPin = () => {
    Alert.alert(
      'Reset PIN',
      'To reset your 4-digit PIN, we will verify your mobile number via OTP again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Verify OTP & Reset',
          onPress: () => {
            router.push('/(auth)/login-phone');
          },
        },
      ]
    );
  };

  const handleSwitchAccount = () => {
    Alert.alert(
      'Sign Out / Switch',
      'Are you sure you want to sign out and log in with a different account?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: () => {
            resetAccount();
            router.replace('/(auth)/login-phone');
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        {/* Top Lock Badge */}
        <View style={styles.iconCircle}>
          <Lock size={26} color={Colors.gold} />
        </View>

        {/* User Greeting */}
        <Text style={styles.title}>
          Welcome, {user?.fullName ? user.fullName.split(' ')[0] : 'Royal Patron'}
        </Text>
        <Text style={styles.subtitle}>
          Enter your 4-digit PIN to securely access your jewellery portfolio.
        </Text>

        {/* 4 Dots */}
        <View style={styles.dotsRow}>
          {[0, 1, 2, 3].map((index) => {
            const isFilled = index < pin.length;
            return (
              <View
                key={index}
                style={[
                  styles.dot,
                  isFilled && styles.dotFilled,
                  errorMsg ? styles.dotError : null,
                ]}
              />
            );
          })}
        </View>

        {/* Error Note */}
        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

        {/* Numeric Keypad */}
        <View style={styles.keypad}>
          {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['BIO', '0', 'DEL']].map(
            (row, rIdx) => (
              <View key={rIdx} style={styles.keyRow}>
                {row.map((item, cIdx) => {
                  if (item === '') {
                    return <View key={cIdx} style={styles.keyEmpty} />;
                  }
                  if (item === 'BIO') {
                    return (
                      <TouchableOpacity
                        key={cIdx}
                        style={styles.keyBtnAction}
                        onPress={handleBiometricAuth}
                        activeOpacity={0.7}
                        disabled={!hasBiometrics}
                      >
                        <Fingerprint
                          size={26}
                          color={hasBiometrics ? Colors.goldLight : '#38322B'}
                        />
                      </TouchableOpacity>
                    );
                  }
                  if (item === 'DEL') {
                    return (
                      <TouchableOpacity
                        key={cIdx}
                        style={styles.keyBtnAction}
                        onPress={handleDelete}
                        activeOpacity={0.7}
                      >
                        <Delete size={22} color="#A8A29E" />
                      </TouchableOpacity>
                    );
                  }
                  return (
                    <TouchableOpacity
                      key={cIdx}
                      style={styles.keyBtn}
                      onPress={() => handleKeyPress(item)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.keyText}>{item}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )
          )}
        </View>

        {/* Forgot PIN, Switch Account & Guest option */}
        <View style={styles.optionsRow}>
          <TouchableOpacity onPress={handleForgotPin} style={styles.optionBtn}>
            <Text style={styles.optionText}>Forgot PIN?</Text>
          </TouchableOpacity>
          <Text style={styles.optionDivider}>•</Text>
          <TouchableOpacity onPress={() => router.replace('/(tabs)')} style={styles.optionBtn}>
            <Text style={[styles.optionText, { color: Colors.gold }]}>Browse Store</Text>
          </TouchableOpacity>
          <Text style={styles.optionDivider}>•</Text>
          <TouchableOpacity onPress={handleSwitchAccount} style={styles.optionBtn}>
            <Text style={styles.optionText}>Switch Account</Text>
          </TouchableOpacity>
        </View>

        {/* Trust Footer */}
        <View style={styles.footerNote}>
          <ShieldCheck size={13} color={Colors.secondary} />
          <Text style={styles.footerText}>Biometric & MPIN Vault Protected</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D0C0A',
  },
  content: {
    flex: 1,
    paddingHorizontal: 28,
    justifyContent: 'center',
    alignItems: 'center',
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(208, 155, 43, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(208, 155, 43, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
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
    marginBottom: 28,
    paddingHorizontal: 12,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 16,
  },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#38322B',
    backgroundColor: 'transparent',
  },
  dotFilled: {
    borderColor: Colors.gold,
    backgroundColor: Colors.gold,
    shadowColor: Colors.gold,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 8,
  },
  dotError: {
    borderColor: '#EF4444',
  },
  errorText: {
    color: '#EF4444',
    fontSize: 12,
    marginBottom: 16,
  },
  keypad: {
    width: '100%',
    maxWidth: 320,
    gap: 14,
    marginTop: 12,
  },
  keyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  keyBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#181614',
    borderWidth: 1,
    borderColor: '#2E2924',
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyBtnAction: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyEmpty: {
    width: 72,
    height: 72,
  },
  keyText: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '600',
  },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 28,
  },
  optionBtn: {
    paddingVertical: 4,
  },
  optionText: {
    color: Colors.goldLight,
    fontSize: 12,
    fontWeight: '600',
  },
  optionDivider: {
    color: '#44403C',
  },
  footerNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 28,
  },
  footerText: {
    color: '#78716C',
    fontSize: 10,
    fontWeight: '500',
  },
});
