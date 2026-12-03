import React from 'react';
import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        contentStyle: {
          backgroundColor: '#0D0C0A',
        },
      }}
    >
      <Stack.Screen name="login-phone" />
      <Stack.Screen name="verify-otp" />
      <Stack.Screen name="register" />
      <Stack.Screen name="set-pin" />
      <Stack.Screen name="unlock" />
    </Stack>
  );
}
