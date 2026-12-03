import React from 'react';
import {
  View,
  Image,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  ImageSourcePropType,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Colors } from '../theme/colors';

interface SchemePromoBannerItem {
  id: string;
  image: ImageSourcePropType;
  route: string;
  accessibilityLabel: string;
}

const SCHEME_PROMO_BANNERS: SchemePromoBannerItem[] = [
  {
    id: 'suvarna-samruddhi',
    image: require('../../assets/images/scheme-banner-home/SARA-Suvarna-Samruddhi-Gold-Savings-Banner.png'),
    route: '/suvarna-samruddhi',
    accessibilityLabel: 'SARA Suvarna Samruddhi Gold Savings Scheme',
  },
  {
    id: 'suvarna-vruddhi',
    image: require('../../assets/images/scheme-banner-home/SARA-Suvarna-Vruddhi-Jewelry-Elegance.png'),
    route: '/suvarna-vruddhi',
    accessibilityLabel: 'SARA Suvarna Vruddhi Jewelry Elegance Scheme',
  },
  {
    id: 'gold-rate-booking-scheme',
    image: require('../../assets/images/scheme-banner-home/SARA-Gold-Rate-Booking-at-Sara-Jewellers.png'),
    route: '/gold-rate-booking-scheme',
    accessibilityLabel: 'SARA Gold Rate Booking Scheme at Sara Jewellers',
  },
];

export const SchemePromoBanners: React.FC = () => {
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const bannerWidth = Math.max(280, (windowWidth > 0 ? windowWidth : 360) - 32);
  const bannerHeight = Math.round(bannerWidth / (1967 / 799));

  return (
    <View style={styles.container}>
      {SCHEME_PROMO_BANNERS.map((banner) => (
        <TouchableOpacity
          key={banner.id}
          activeOpacity={0.88}
          onPress={() => router.push(banner.route as any)}
          style={[styles.card, { height: bannerHeight }]}
          accessibilityRole="button"
          accessibilityLabel={banner.accessibilityLabel}
        >
          <Image
            source={banner.image}
            style={[styles.bannerImage, { height: bannerHeight }]}
            resizeMode="contain"
          />
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 16,
    marginTop: 20,
    marginBottom: 8,
    gap: 14,
  },
  card: {
    width: '100%',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#F8F6F2',
    borderWidth: 1,
    borderColor: Colors.borderLight,
    elevation: 2,
    boxShadow: '0px 1px 4px rgba(0, 0, 0, 0.06)',
  },
  bannerImage: {
    width: '100%',
  },
});
