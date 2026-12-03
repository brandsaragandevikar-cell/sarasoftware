import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
  Linking,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { Colors, FontFamily } from '../theme/colors';
import { MessageCircle, Phone, Lock, Clock, ShieldCheck } from 'lucide-react-native';

export default function GoldRateBookingSchemeScreen() {
  const { width: windowWidth } = useWindowDimensions();
  const bannerWidth = Math.max(280, (windowWidth > 0 ? windowWidth : 360) - 32);
  const bannerHeight = Math.round(bannerWidth / (1967 / 799));

  const handleWhatsApp = () => {
    Linking.openURL(
      'https://wa.me/919913387779?text=Hello%20Sara%20Gandevikar%20Jewellers%2C%20I%20would%20like%20to%20book%20advance%20gold%20rate%20under%20the%20Gold%20Rate%20Booking%20Scheme.'
    );
  };

  const handleCall = () => {
    Linking.openURL('tel:+919913387779');
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      {/* Top Banner Image */}
      <View style={[styles.bannerCard, { height: bannerHeight }]}>
        <Image
          source={require('../../assets/images/scheme-banner-home/SARA-Gold-Rate-Booking-at-Sara-Jewellers.png')}
          style={[styles.bannerImage, { height: bannerHeight }]}
          resizeMode="contain"
        />
      </View>

      <Text style={styles.title}>Gold Rate Booking at Sara Jewellers</Text>
      <Text style={styles.subtitle}>
        Lock in today&apos;s gold rate for your upcoming jewellery purchase and protect your budget against gold price volatility and market surges.
      </Text>

      {/* Highlights */}
      <View style={styles.highlightsContainer}>
        <View style={styles.highlightItem}>
          <Lock size={20} color={Colors.goldDark} />
          <View style={styles.highlightTextContainer}>
            <Text style={styles.highlightTitle}>Rate Protection Guarantee</Text>
            <Text style={styles.highlightDesc}>Secure current bullion prices for future delivery with total peace of mind.</Text>
          </View>
        </View>

        <View style={styles.highlightItem}>
          <Clock size={20} color={Colors.goldDark} />
          <View style={styles.highlightTextContainer}>
            <Text style={styles.highlightTitle}>Flexible Booking Period</Text>
            <Text style={styles.highlightDesc}>Convenient redemption windows tailored for your wedding and festival plans.</Text>
          </View>
        </View>

        <View style={styles.highlightItem}>
          <ShieldCheck size={20} color={Colors.goldDark} />
          <View style={styles.highlightTextContainer}>
            <Text style={styles.highlightTitle}>Transparent Billing</Text>
            <Text style={styles.highlightDesc}>Clear live gold rates with complete documentation from SARA Gandevikar Jewellers.</Text>
          </View>
        </View>
      </View>

      <Text style={styles.infoText}>
        To book your rate today, please visit our showroom or contact us directly on WhatsApp or phone.
      </Text>

      {/* Action Buttons */}
      <View style={styles.actions}>
        <TouchableOpacity style={styles.whatsappBtn} onPress={handleWhatsApp} activeOpacity={0.88}>
          <MessageCircle size={18} color="#FFF" />
          <Text style={styles.whatsappBtnText}>Inquire on WhatsApp</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.callBtn} onPress={handleCall} activeOpacity={0.88}>
          <Phone size={18} color={Colors.primary} />
          <Text style={styles.callBtnText}>Call Showroom</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    padding: 16,
    paddingBottom: 40,
  },
  bannerCard: {
    width: '100%',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#F8F6F2',
    borderWidth: 1,
    borderColor: Colors.borderLight,
    elevation: 2,
    boxShadow: '0px 1px 4px rgba(0, 0, 0, 0.06)',
    marginBottom: 20,
  },
  bannerImage: {
    width: '100%',
  },
  title: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700',
    color: Colors.primary,
    marginBottom: 8,
    textAlign: 'center',
    lineHeight: 26,
  },
  subtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
    paddingHorizontal: 8,
  },
  highlightsContainer: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 16,
    gap: 16,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: 20,
  },
  highlightItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  highlightTextContainer: {
    flex: 1,
  },
  highlightTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 2,
  },
  highlightDesc: {
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 16,
  },
  infoText: {
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 24,
    paddingHorizontal: 12,
  },
  actions: {
    width: '100%',
    gap: 12,
  },
  whatsappBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#15803D',
    paddingVertical: 14,
    borderRadius: 12,
  },
  whatsappBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.surface,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.primaryBorder,
  },
  callBtnText: {
    color: Colors.primary,
    fontSize: 14,
    fontWeight: '700',
  },
});
