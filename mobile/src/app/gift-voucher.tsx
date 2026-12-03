import React from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, Linking, ScrollView } from 'react-native';
import { Colors, FontFamily } from '../theme/colors';
import { MessageCircle, Phone, Sparkles } from 'lucide-react-native';

export default function GiftVoucherScreen() {
  const handleWhatsApp = () => {
    Linking.openURL(
      'https://wa.me/919913387779?text=Hello%20Sara%20Gandevikar%20Jewellers%2C%20I%20would%20like%20to%20purchase%20a%20Gift%20Voucher.'
    );
  };

  const handleCall = () => {
    Linking.openURL('tel:+919913387779');
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <View style={styles.iconCard}>
        <Image
          source={require('../../assets/images/03_Gift_Voucher_Icon.png')}
          style={styles.iconImage}
          resizeMode="contain"
        />
      </View>

      <Text style={styles.title}>Gift Voucher</Text>
      <Text style={styles.subtitle}>
        The perfect gift of gold and diamond elegance for weddings, anniversaries, birthdays, and celebrations.
      </Text>

      <View style={styles.comingSoonBadge}>
        <Sparkles size={14} color={Colors.secondary} />
        <Text style={styles.comingSoonText}>FEATURE LAUNCHING SOON</Text>
      </View>

      <Text style={styles.infoText}>
        Physical gift vouchers with personalized greetings are available directly at our Vadodara showrooms.
      </Text>

      <View style={styles.actions}>
        <TouchableOpacity style={styles.whatsappBtn} onPress={handleWhatsApp}>
          <MessageCircle size={18} color="#FFF" />
          <Text style={styles.whatsappBtnText}>Inquire on WhatsApp</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.callBtn} onPress={handleCall}>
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
    alignItems: 'center',
    padding: 24,
    paddingTop: 40,
  },
  iconCard: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.secondaryBorder,
    boxShadow: '0px 4px 10px rgba(0, 0, 0, 0.06)',
    elevation: 3,
    marginBottom: 20,
  },
  iconImage: {
    width: 90,
    height: 90,
  },
  title: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700',
    color: Colors.primary,
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  comingSoonBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.secondaryMuted,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.secondaryBorder,
    marginBottom: 16,
  },
  comingSoonText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.secondaryDark,
    letterSpacing: 0.8,
  },
  infoText: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 32,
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

