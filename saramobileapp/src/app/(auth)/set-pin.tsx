import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Lock, Delete, ShieldCheck } from 'lucide-react-native';
import { Colors, FontFamily } from '../../theme/colors';
import { useAuthStore } from '../../store/useAuthStore';

export default function SetPinScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const setPin = useAuthStore((s) => s.setPin);
  const setBiometricEnabled = useAuthStore((s) => s.setBiometricEnabled);

  const hasExistingRealName =
    Boolean(user?.fullName) &&
    user?.fullName !== 'SARA Royal Patron' &&
    user?.fullName !== 'Walk-in Patron';

  const [fullName, setFullName] = useState(hasExistingRealName ? user!.fullName : '');
  const [step, setStep] = useState<'create' | 'confirm'>('create');
  const [firstPin, setFirstPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const currentPin = step === 'create' ? firstPin : confirmPin;

  const handleKeyPress = (num: string) => {
    if (currentPin.length >= 4) return;

    const nextVal = currentPin + num;
    if (step === 'create') {
      setFirstPin(nextVal);
      if (nextVal.length === 4) {
        setTimeout(() => {
          setStep('confirm');
        }, 200);
      }
    } else {
      setConfirmPin(nextVal);
      if (nextVal.length === 4) {
        setTimeout(() => {
          handleFinalizePin(nextVal);
        }, 200);
      }
    }
  };

  const handleDelete = () => {
    if (step === 'create') {
      setFirstPin((prev) => prev.slice(0, -1));
    } else {
      setConfirmPin((prev) => prev.slice(0, -1));
    }
  };

  const handleFinalizePin = async (confirmed: string) => {
    if (firstPin !== confirmed) {
      Alert.alert('PIN Mismatch', 'The 4-digit PINs do not match. Please try setting it again.', [
        {
          text: 'Try Again',
          onPress: () => {
            setFirstPin('');
            setConfirmPin('');
            setStep('create');
          },
        },
      ]);
      return;
    }

    const res = await setPin(confirmed, fullName.trim() || undefined);
    if (!res.success) {
      Alert.alert('Error', res.error || 'Could not save PIN. Please verify OTP again.');
      setFirstPin('');
      setConfirmPin('');
      setStep('create');
      return;
    }

    // Optional biometric prompt
    Alert.alert(
      'Royal Privilege Security',
      'Would you like to enable Fingerprint / FaceID for quicker sign in next time?',
      [
        {
          text: 'Skip',
          style: 'cancel',
          onPress: () => router.replace('/(tabs)'),
        },
        {
          text: 'Enable Biometrics',
          onPress: () => {
            setBiometricEnabled(true);
            router.replace('/(tabs)');
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        {/* Top Icon */}
        <View style={styles.iconCircle}>
          <Lock size={26} color={Colors.gold} />
        </View>

        {/* Title */}
        <Text style={styles.title}>
          {step === 'create' ? 'Set 4-Digit Security PIN' : 'Confirm Your Security PIN'}
        </Text>
        <Text style={styles.subtitle}>
          {step === 'create'
            ? 'Choose a 4-digit PIN for swift and secure daily access to your jewellery collection.'
            : 'Please re-enter your 4-digit PIN to confirm.'}
        </Text>

        {!hasExistingRealName && step === 'create' && (
          <View style={styles.nameInputWrap}>
            <TextInput
              style={styles.nameInput}
              placeholder="Your Full Name (Optional)"
              placeholderTextColor="#78716C"
              value={fullName}
              onChangeText={setFullName}
            />
          </View>
        )}

        {/* 4 Dots */}
        <View style={styles.dotsRow}>
          {[0, 1, 2, 3].map((index) => {
            const isFilled = index < currentPin.length;
            return (
              <View
                key={index}
                style={[styles.dot, isFilled && styles.dotFilled]}
              />
            );
          })}
        </View>

        {/* Step Indicator */}
        <View style={styles.stepBadge}>
          <Text style={styles.stepText}>
            STEP {step === 'create' ? '1 of 2: Create PIN' : '2 of 2: Confirm PIN'}
          </Text>
        </View>

        {/* Custom Numeric Keypad */}
        <View style={styles.keypad}>
          {[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'DEL']].map(
            (row, rIdx) => (
              <View key={rIdx} style={styles.keyRow}>
                {row.map((item, cIdx) => {
                  if (item === '') {
                    return <View key={cIdx} style={styles.keyEmpty} />;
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

        {/* Trust Footer */}
        <View style={styles.footerNote}>
          <ShieldCheck size={14} color={Colors.secondary} />
          <Text style={styles.footerText}>
            Your MPIN is stored locally with hardware-backed encryption.
          </Text>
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
    marginBottom: 20,
    paddingHorizontal: 8,
  },
  nameInputWrap: {
    width: '100%',
    maxWidth: 300,
    marginBottom: 18,
  },
  nameInput: {
    fontFamily: FontFamily.regular,
    backgroundColor: '#181614',
    borderWidth: 1,
    borderColor: '#38322B',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    color: '#FFFFFF',
    fontSize: 14,
    textAlign: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 20,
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
  stepBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#1C1917',
    borderWidth: 1,
    borderColor: '#2E2924',
    marginBottom: 32,
  },
  stepText: {
    color: Colors.goldLight,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  keypad: {
    width: '100%',
    maxWidth: 320,
    gap: 14,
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
  footerNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 32,
  },
  footerText: {
    color: '#78716C',
    fontSize: 10,
    fontWeight: '500',
  },
});
