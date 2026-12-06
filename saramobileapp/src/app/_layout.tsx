import React, { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet, Platform } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { Colors, FontFamily, FontSize } from '../theme/colors';
import { useAuthStore } from '../store/useAuthStore';
import { listenForReminderTaps } from '../services/reminderNotifications';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 60 * 1000,
    },
  },
});

function AuthProtection({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const segments = useSegments();
  const { isRegistered, isUnlocked, needsRegistration, _hasHydrated } = useAuthStore();

  // Tapping a Gold SIP reminder notification opens the Gold SIP screen
  useEffect(() => listenForReminderTaps(() => router.push('/gold-sip' as any)), [router]);

  useEffect(() => {
    if (!_hasHydrated) return;

    const timeout = setTimeout(() => {
      const inAuthGroup = segments[0] === '(auth)';
      if (isRegistered && isUnlocked && !needsRegistration && inAuthGroup) {
        // User already authenticated & unlocked: go to main app
        router.replace('/(tabs)');
      }
    }, 100);

    return () => clearTimeout(timeout);
  }, [_hasHydrated, isRegistered, isUnlocked, needsRegistration, segments]);

  return (
    <View style={{ flex: 1 }}>
      {children}
      {!_hasHydrated && (
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: '#0D0C0A',
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: 999999,
            },
          ]}
        >
          <ActivityIndicator size="large" color="#d09b2b" />
        </View>
      )}
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.style.fontFamily = `'Inter_400Regular', 'Inter', system-ui, sans-serif`;
      document.body.style.fontFamily = `'Inter_400Regular', 'Inter', system-ui, sans-serif`;
      document.body.style.fontSize = '14px';
    }
  }, []);

  if (!fontsLoaded && !fontError) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: '#0D0C0A',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <ActivityIndicator size="large" color="#d09b2b" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="dark" />
        <AuthProtection>
          <Stack
            screenOptions={{
              headerStyle: {
                backgroundColor: Colors.surface,
              },
              headerTintColor: Colors.primary,
              headerTitleStyle: {
                fontFamily: FontFamily.semibold,
                fontWeight: '600',
                fontSize: FontSize.heading,
              },
              headerShadowVisible: false,
              contentStyle: {
                backgroundColor: Colors.background,
              },
            }}
          >
            <Stack.Screen
              name="index"
              options={{
                headerShown: false,
              }}
            />
            <Stack.Screen
              name="(auth)"
              options={{
                headerShown: false,
              }}
            />
            <Stack.Screen
              name="(tabs)"
              options={{
                headerShown: false,
              }}
            />
            <Stack.Screen
              name="product/[id]"
              options={{
                title: 'Jewellery Details',
                headerBackTitle: 'Back',
              }}
            />
            <Stack.Screen
              name="digi-gold"
              options={{
                title: 'Digi Gold & Silver',
                headerBackTitle: 'Back',
              }}
            />
            <Stack.Screen
              name="passbook"
              options={{
                title: 'My Passbook',
                headerBackTitle: 'Back',
              }}
            />
            <Stack.Screen
              name="gold-sip"
              options={{
                title: 'Gold SIP',
                headerBackTitle: 'Back',
              }}
            />
            <Stack.Screen
              name="gift-voucher"
              options={{
                title: 'Gift Voucher',
                headerBackTitle: 'Back',
              }}
            />
            <Stack.Screen
              name="gold-rate-booking"
              options={{
                title: 'Gold Rate Booking',
                headerBackTitle: 'Back',
              }}
            />
            <Stack.Screen
              name="suvarna-samruddhi"
              options={{
                title: 'Suvarna Samruddhi Scheme',
                headerBackTitle: 'Back',
              }}
            />
            <Stack.Screen
              name="suvarna-vruddhi"
              options={{
                title: 'Suvarna Vruddhi Scheme',
                headerBackTitle: 'Back',
              }}
            />
            <Stack.Screen
              name="gold-rate-booking-scheme"
              options={{
                title: 'Gold Rate Booking',
                headerBackTitle: 'Back',
              }}
            />
            <Stack.Screen
              name="my-purchases"
              options={{
                title: 'My Jewellery Purchases',
                headerBackTitle: 'Back',
              }}
            />
            <Stack.Screen
              name="+not-found"
              options={{
                title: 'Not Found',
              }}
            />
          </Stack>
        </AuthProtection>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
