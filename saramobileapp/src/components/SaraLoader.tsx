import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View, type ViewStyle } from 'react-native';
import { Colors } from '../theme/colors';

const LOGO = require('../../assets/images/loading-img.png');

interface SaraLoaderProps {
  /** Text under the logo, e.g. "Curating luxury jewellery..." */
  message?: string;
  /** Show a "Try again" button (for load errors) */
  onRetry?: () => void;
  /** Smaller version for sections inside a page */
  compact?: boolean;
  /** Pulse the logo (loading). Off for a static error/empty state. */
  animated?: boolean;
  style?: ViewStyle;
}

/** SARA logo loader used wherever products or rates are loading (or failed to load). */
export function SaraLoader({ message, onRetry, compact = false, animated = true, style }: SaraLoaderProps) {
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!animated) {
      opacity.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.35, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [animated, opacity]);

  return (
    <View
      style={[styles.container, compact && styles.compact, style]}
      accessibilityRole={animated ? 'progressbar' : undefined}
      accessibilityLabel={message || (animated ? 'Loading' : undefined)}
    >
      <Animated.Image
        source={LOGO}
        style={[compact ? styles.logoCompact : styles.logo, { opacity }]}
        resizeMode="contain"
      />
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {onRetry ? (
        <TouchableOpacity style={styles.retryBtn} onPress={onRetry} accessibilityRole="button">
          <Text style={styles.retryText}>Try again</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  compact: { flex: 0, paddingVertical: 20 },
  logo: { width: 140, height: 104 },
  logoCompact: { width: 90, height: 67 },
  message: { marginTop: 12, fontSize: 13.5, color: Colors.textSecondary, textAlign: 'center' },
  retryBtn: {
    marginTop: 14,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
  },
  retryText: { color: Colors.primary, fontWeight: '700', fontSize: 13 },
});
