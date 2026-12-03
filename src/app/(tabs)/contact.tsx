import { useEffect } from 'react';
import { Linking } from 'react-native';
import { useRouter } from 'expo-router';

export default function ContactScreen() {
  const router = useRouter();

  useEffect(() => {
    Linking.openURL('https://wa.me/919913387779');
    // Wrap in setTimeout to prevent synchronous NavigationContainer update warning
    setTimeout(() => {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)');
      }
    }, 100);
  }, [router]);

  return null;
}
