import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TouchableWithoutFeedback,
  ScrollView,
  Animated,
  Easing,
  useWindowDimensions,
  Linking,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useQuery } from '@tanstack/react-query';
import {
  X,
  Sparkles,
  Search,
  Heart,
  MessageCircle,
  Phone,
  Clock,
  ShieldCheck,
  Award,
  ChevronRight,
  TrendingUp,
  Gem,
  Store,
  Coins,
} from 'lucide-react-native';
import { Colors } from '../theme/colors';
import { productsApi, rateUnitLabel } from '../services/productsApi';
import { useFavouritesStore } from '../store/useFavouritesStore';

interface MenuDrawerProps {
  visible: boolean;
  onClose: () => void;
}

const METAL_FILTERS = [
  {
    title: '22K Gold Jewellery',
    subtitle: '916 BIS Hallmarked bridal & daily wear',
    purity: '22K',
  },
  {
    title: '18K Diamond Jewellery',
    subtitle: 'Certified real natural diamonds',
    purity: 'Diamond',
  },
  {
    title: 'Silver Ornaments',
    subtitle: 'Payal, mekhla, puja articles & gifts',
    purity: 'Silver',
  },
  {
    title: '950 Platinum Collection',
    subtitle: 'Contemporary rings & couple bands',
    purity: 'Platinum',
  },
] as const;

const SCHEME_LINKS = [
  { title: 'Digi Gold & Silver', route: '/digi-gold' },
  { title: 'Gold SIP Plan', route: '/gold-sip' },
  { title: 'Gift Vouchers', route: '/gift-voucher' },
  { title: 'Gold Rate Booking', route: '/gold-rate-booking' },
] as const;

export const MenuDrawer: React.FC<MenuDrawerProps> = ({ visible, onClose }) => {
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const drawerWidth = Math.min(Math.round(windowWidth * 0.84), 340);

  const [modalVisible, setModalVisible] = useState(visible);
  const [slideAnim] = useState(() => new Animated.Value(-drawerWidth));
  const [backdropAnim] = useState(() => new Animated.Value(0));

  const favourites = useFavouritesStore((s) => s.favourites);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: productsApi.getCategories,
    staleTime: 5 * 60 * 1000,
  });

  const { data: rates = [] } = useQuery({
    queryKey: ['liveRates'],
    queryFn: productsApi.getLiveRates,
    staleTime: 60 * 1000,
  });

  useEffect(() => {
    if (visible) {
      const rafId = requestAnimationFrame(() => {
        setModalVisible(true);
        slideAnim.setValue(-drawerWidth);
        backdropAnim.setValue(0);
        Animated.parallel([
          Animated.timing(slideAnim, {
            toValue: 0,
            duration: 260,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(backdropAnim, {
            toValue: 1,
            duration: 240,
            useNativeDriver: true,
          }),
        ]).start();
      });
      return () => cancelAnimationFrame(rafId);
    } else if (modalVisible) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -drawerWidth,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) {
          setModalVisible(false);
        }
      });
    }
  }, [visible, drawerWidth, modalVisible, slideAnim, backdropAnim]);

  const navigateAndClose = (route: string) => {
    onClose();
    setTimeout(() => {
      router.push(route as any);
    }, 180);
  };

  const handleOpenWhatsApp = () => {
    onClose();
    Linking.openURL(
      'https://wa.me/919913387779?text=Hello%20Sara%20Gandevikar%20Jewellers%2C%20I%20have%20an%20inquiry.',
    );
  };

  const handleCall = () => {
    Linking.openURL('tel:+919913387779');
  };

  if (!modalVisible) {
    return null;
  }

  return (
    <Modal
      transparent
      visible={modalVisible}
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.overlayContainer}>
        {/* Animated Backdrop */}
        <TouchableWithoutFeedback onPress={onClose}>
          <Animated.View
            style={[
              styles.backdrop,
              {
                opacity: backdropAnim,
              },
            ]}
          />
        </TouchableWithoutFeedback>

        {/* Slide-In Left Drawer Panel */}
        <Animated.View
          style={[
            styles.drawerPanel,
            {
              width: drawerWidth,
              transform: [{ translateX: slideAnim }],
            },
          ]}
        >
          {/* Top Brand Header inside Drawer */}
          <View style={styles.drawerHeader}>
            <View style={styles.drawerHeaderTop}>
              <View style={styles.brandBadge}>
                <Award size={12} color={Colors.goldLight} />
                <Text style={styles.brandBadgeText}>HERITAGE SINCE 1927</Text>
              </View>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={onClose}
                accessibilityLabel="Close menu"
                accessibilityRole="button"
              >
                <X size={20} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            <View style={styles.brandRow}>
              <Image
                source={require('../../assets/images/sara-logo-3.png')}
                style={styles.drawerLogo}
                resizeMode="contain"
              />
              <View style={styles.brandTextWrap}>
                <Text style={styles.brandTitle}>SARA GANDEVIKAR</Text>
                <Text style={styles.brandSubtitle}>JEWELLERS PVT. LTD.</Text>
              </View>
            </View>
          </View>

          {/* Scrollable Drawer Content */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Quick Access 2x2 Grid */}
            <View style={styles.quickGrid}>
              <TouchableOpacity
                style={styles.quickCard}
                onPress={() => navigateAndClose('/(tabs)/catalogue')}
              >
                <View
                  style={[
                    styles.quickIconCircle,
                    { backgroundColor: Colors.secondaryMuted },
                  ]}
                >
                  <Sparkles size={18} color={Colors.secondary} />
                </View>
                <Text style={styles.quickCardLabel}>Catalogue</Text>
                <Text style={styles.quickCardSub}>All Collections</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickCard}
                onPress={() => navigateAndClose('/(tabs)/search')}
              >
                <View
                  style={[
                    styles.quickIconCircle,
                    { backgroundColor: Colors.primaryMuted },
                  ]}
                >
                  <Search size={18} color={Colors.primary} />
                </View>
                <Text style={styles.quickCardLabel}>Search</Text>
                <Text style={styles.quickCardSub}>Find Designs</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickCard}
                onPress={() => navigateAndClose('/(tabs)/favourites')}
              >
                <View
                  style={[
                    styles.quickIconCircle,
                    { backgroundColor: 'rgba(220, 38, 38, 0.1)' },
                  ]}
                >
                  <Heart size={18} color={Colors.error} />
                </View>
                <Text style={styles.quickCardLabel}>Wishlist</Text>
                <Text style={styles.quickCardSub}>
                  {favourites.length} {favourites.length === 1 ? 'item' : 'items'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.quickCard}
                onPress={handleOpenWhatsApp}
              >
                <View
                  style={[
                    styles.quickIconCircle,
                    { backgroundColor: 'rgba(21, 128, 61, 0.1)' },
                  ]}
                >
                  <MessageCircle size={18} color="#15803D" />
                </View>
                <Text style={styles.quickCardLabel}>WhatsApp</Text>
                <Text style={styles.quickCardSub}>Instant Support</Text>
              </TouchableOpacity>
            </View>

            {/* Jewellery Categories */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleRow}>
                  <Gem size={16} color={Colors.goldDark} />
                  <Text style={styles.sectionTitle}>Jewellery Categories</Text>
                </View>
                <TouchableOpacity
                  onPress={() => navigateAndClose('/(tabs)/catalogue')}
                >
                  <Text style={styles.viewAllText}>View All</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.cardList}>
                {categories
                  .filter((c) => c.id !== 'all')
                  .map((cat, idx, arr) => (
                    <TouchableOpacity
                      key={cat.id}
                      style={[
                        styles.listRow,
                        idx === arr.length - 1 && styles.listRowLast,
                      ]}
                      onPress={() =>
                        navigateAndClose(
                          `/(tabs)/catalogue?category=${encodeURIComponent(cat.id)}&purity=all`,
                        )
                      }
                    >
                      <Text style={styles.listRowTitle}>{cat.name}</Text>
                      <ChevronRight size={15} color={Colors.textMuted} />
                    </TouchableOpacity>
                  ))}
              </View>
            </View>

            {/* Shop by Metal */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleRow}>
                  <Sparkles size={16} color={Colors.goldDark} />
                  <Text style={styles.sectionTitle}>Shop by Metal</Text>
                </View>
              </View>

              <View style={styles.cardList}>
                {METAL_FILTERS.map((metal, idx) => (
                  <TouchableOpacity
                    key={metal.title}
                    style={[
                      styles.listRow,
                      idx === METAL_FILTERS.length - 1 && styles.listRowLast,
                    ]}
                    onPress={() =>
                      navigateAndClose(
                        `/(tabs)/catalogue?category=all&purity=${encodeURIComponent(metal.purity)}`,
                      )
                    }
                  >
                    <View style={styles.rowInfo}>
                      <Text style={styles.listRowTitle}>{metal.title}</Text>
                      <Text style={styles.listRowSub}>{metal.subtitle}</Text>
                    </View>
                    <ChevronRight size={15} color={Colors.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Gold Schemes & Services */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleRow}>
                  <Coins size={16} color={Colors.goldDark} />
                  <Text style={styles.sectionTitle}>Gold Schemes & Services</Text>
                </View>
              </View>

              <View style={styles.cardList}>
                {SCHEME_LINKS.map((scheme, idx) => (
                  <TouchableOpacity
                    key={scheme.route}
                    style={[
                      styles.listRow,
                      idx === SCHEME_LINKS.length - 1 && styles.listRowLast,
                    ]}
                    onPress={() => navigateAndClose(scheme.route)}
                  >
                    <Text style={styles.listRowTitle}>{scheme.title}</Text>
                    <ChevronRight size={15} color={Colors.textMuted} />
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Live Bullion Rates */}
            {rates.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionTitleRow}>
                    <TrendingUp size={16} color={Colors.goldDark} />
                    <Text style={styles.sectionTitle}>Live Bullion Rates</Text>
                  </View>
                  <Text style={styles.liveBadge}>LIVE</Text>
                </View>

                <View style={styles.ratesGrid}>
                  {rates.slice(0, 4).map((rate) => (
                    <View key={rate.id} style={styles.rateCard}>
                      <Text style={styles.rateMetal}>{rate.metal}</Text>
                      <Text style={styles.ratePrice}>
                        ₹{rate.displayRate.toLocaleString('en-IN')}{rateUnitLabel(rate.displayUnit)}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Showroom & Support */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleRow}>
                  <Store size={16} color={Colors.goldDark} />
                  <Text style={styles.sectionTitle}>Showroom & Support</Text>
                </View>
              </View>

              <View style={styles.infoCard}>
                <View style={styles.infoRow}>
                  <Store size={15} color={Colors.goldDark} />
                  <View style={styles.infoTextWrap}>
                    <Text style={styles.infoLabel}>Main Showroom</Text>
                    <Text style={styles.infoValue}>
                      Dandia Bazar & Waghodia Road, Vadodara
                    </Text>
                  </View>
                </View>

                <View style={styles.infoDivider} />

                <View style={styles.infoRow}>
                  <Clock size={15} color={Colors.goldDark} />
                  <View style={styles.infoTextWrap}>
                    <Text style={styles.infoLabel}>Store Hours</Text>
                    <Text style={styles.infoValue}>
                      10:30 AM – 8:30 PM (Open 7 Days)
                    </Text>
                  </View>
                </View>

                <View style={styles.infoDivider} />

                <TouchableOpacity style={styles.infoRow} onPress={handleCall}>
                  <Phone size={15} color={Colors.goldDark} />
                  <View style={styles.infoTextWrap}>
                    <Text style={styles.infoLabel}>Call Showroom</Text>
                    <Text
                      style={[
                        styles.infoValue,
                        { color: Colors.goldDark, fontWeight: '700' },
                      ]}
                    >
                      +91 99133 87779
                    </Text>
                  </View>
                  <ChevronRight size={15} color={Colors.textMuted} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Trust Badges */}
            <View style={styles.trustRow}>
              <View style={styles.trustItem}>
                <ShieldCheck size={16} color={Colors.goldDark} />
                <Text style={styles.trustText}>100% Hallmarked</Text>
              </View>
              <View style={styles.trustItem}>
                <Award size={16} color={Colors.goldDark} />
                <Text style={styles.trustText}>Certified Diamonds</Text>
              </View>
            </View>

            <View style={styles.footerNote}>
              <Text style={styles.footerText}>
                SARA Gandevikar Jewellers App v{Constants.expoConfig?.version}
              </Text>
              <Text style={styles.footerSubText}>
                Purity • Trust • Craftsmanship
              </Text>
            </View>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlayContainer: {
    flex: 1,
    flexDirection: 'row',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(18, 12, 24, 0.55)',
  },
  drawerPanel: {
    height: '100%',
    backgroundColor: Colors.background,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
    boxShadow: '4px 0px 20px rgba(0, 0, 0, 0.22)',
    elevation: 16,
  },
  drawerHeader: {
    backgroundColor: Colors.primaryDark,
    paddingTop: 44,
    paddingBottom: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1.5,
    borderBottomColor: Colors.goldBorder,
  },
  drawerHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(208, 155, 43, 0.18)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 16,
  },
  brandBadgeText: {
    color: Colors.goldLight,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  drawerLogo: {
    width: 54,
    height: 40,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 4,
  },
  brandTextWrap: {
    flex: 1,
  },
  brandTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 1,
  },
  brandSubtitle: {
    color: Colors.goldLight,
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 1.5,
    marginTop: 2,
  },
  scrollContent: {
    padding: 14,
    paddingBottom: 36,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  quickCard: {
    width: '48.4%',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  quickIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  quickCardLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
  quickCardSub: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 1,
  },
  section: {
    marginBottom: 18,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  viewAllText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.goldDark,
  },
  cardList: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 13,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  listRowLast: {
    borderBottomWidth: 0,
  },
  rowInfo: {
    flex: 1,
    paddingRight: 8,
  },
  listRowTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
  },
  listRowSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  liveBadge: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#15803D',
    backgroundColor: 'rgba(21, 128, 61, 0.12)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
    letterSpacing: 0.6,
  },
  ratesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  rateCard: {
    width: '48.4%',
    backgroundColor: Colors.surface,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  rateMetal: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  ratePrice: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.primary,
    marginTop: 2,
  },
  infoCard: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 5,
  },
  infoTextWrap: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 10.5,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  infoValue: {
    fontSize: 12,
    color: Colors.text,
    marginTop: 1,
  },
  infoDivider: {
    height: 1,
    backgroundColor: Colors.borderLight,
    marginVertical: 6,
  },
  trustRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
    marginBottom: 14,
  },
  trustItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  trustText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  footerNote: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  footerText: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  footerSubText: {
    fontSize: 10,
    color: Colors.goldDark,
    marginTop: 2,
    letterSpacing: 0.8,
  },
});
