import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Linking,
} from 'react-native';
import { Colors } from '../../theme/colors';
import { Header } from '../../components/Header';
import { useQuery } from '@tanstack/react-query';
import { productsApi, rateUnitLabel } from '../../services/productsApi';
import { schemesApi } from '../../services/schemesApi';
import { useRouter } from 'expo-router';
import { useFavouritesStore } from '../../store/useFavouritesStore';
import {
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
  MapPin,
} from 'lucide-react-native';

export default function MenuScreen() {
  const router = useRouter();
  const favourites = useFavouritesStore((s) => s.favourites);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: productsApi.getCategories,
    staleTime: 5 * 60 * 1000,
  });

  // Showrooms ticked "Show on website & app" in CMS > Branches
  const { data: showrooms = [] } = useQuery({
    queryKey: ['public-branches'],
    queryFn: () => schemesApi.getBranches(),
    staleTime: 10 * 60 * 1000,
  });

  const { data: rates = [] } = useQuery({
    queryKey: ['liveRates'],
    queryFn: productsApi.getLiveRates,
    staleTime: 60 * 1000,
  });

  const handleOpenWhatsApp = () => {
    Linking.openURL(
      'https://wa.me/919913387779?text=Hello%20Sara%20Gandevikar%20Jewellers%2C%20I%20have%20an%20inquiry.'
    );
  };

  const handleCall = () => {
    Linking.openURL('tel:+919913387779');
  };

  return (
    <View style={styles.screen}>
      <Header />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Brand Card */}
        <View style={styles.brandCard}>
          <View style={styles.brandBadge}>
            <Award size={13} color={Colors.goldDark} />
            <Text style={styles.brandBadgeText}>HERITAGE SINCE 1927</Text>
          </View>
          <Text style={styles.brandTitle}>SARA GANDEVIKAR</Text>
          <Text style={styles.brandSubtitle}>JEWELLERS PVT. LTD.</Text>
          <Text style={styles.brandTagline}>
            Crafting pure gold, diamond, & silver heirlooms for generations.
          </Text>
        </View>

        {/* Quick Access Menu Cards */}
        <View style={styles.quickGrid}>
          <TouchableOpacity
            style={styles.quickCard}
            onPress={() => router.push('/(tabs)/catalogue')}
          >
            <View style={[styles.quickIconCircle, { backgroundColor: Colors.secondaryMuted }]}>
              <Sparkles size={20} color={Colors.secondary} />
            </View>
            <Text style={styles.quickCardLabel}>Catalogue</Text>
            <Text style={styles.quickCardSub}>All Collections</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickCard}
            onPress={() => router.push('/(tabs)/search')}
          >
            <View style={[styles.quickIconCircle, { backgroundColor: Colors.primaryMuted }]}>
              <Search size={20} color={Colors.primary} />
            </View>
            <Text style={styles.quickCardLabel}>Search</Text>
            <Text style={styles.quickCardSub}>Find Designs</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickCard}
            onPress={() => router.push('/(tabs)/favourites')}
          >
            <View style={[styles.quickIconCircle, { backgroundColor: 'rgba(220, 38, 38, 0.1)' }]}>
              <Heart size={20} color={Colors.error} />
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
            <View style={[styles.quickIconCircle, { backgroundColor: 'rgba(21, 128, 61, 0.1)' }]}>
              <MessageCircle size={20} color="#15803D" />
            </View>
            <Text style={styles.quickCardLabel}>WhatsApp</Text>
            <Text style={styles.quickCardSub}>Instant Support</Text>
          </TouchableOpacity>
        </View>

        {/* Categories Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <Gem size={17} color={Colors.goldDark} />
              <Text style={styles.sectionTitle}>Jewellery Categories</Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/(tabs)/catalogue')}>
              <Text style={styles.viewAllText}>View All</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.categoryList}>
            {categories
              .filter((c) => c.id !== 'all')
              .map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  style={styles.categoryRow}
                  onPress={() => router.push(`/(tabs)/catalogue?category=${cat.id}`)}
                >
                  <Text style={styles.categoryRowText}>{cat.name}</Text>
                  <ChevronRight size={16} color={Colors.textMuted} />
                </TouchableOpacity>
              ))}
          </View>
        </View>

        {/* Precious Metals Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <Sparkles size={17} color={Colors.goldDark} />
              <Text style={styles.sectionTitle}>Shop by Metal</Text>
            </View>
          </View>

          <View style={styles.metalList}>
            {[
              {
                title: '22K Gold Jewellery',
                subtitle: '916 BIS Hallmarked bridal & daily wear',
                category: 'all',
              },
              {
                title: '18K Diamond Jewellery',
                subtitle: 'Certified real natural diamonds',
                category: 'all',
              },
              {
                title: '925 Sterling Silver',
                subtitle: 'Payal, puja articles, chains & gifts',
                category: 'all',
              },
              {
                title: '950 Platinum Collection',
                subtitle: 'Contemporary rings & couple bands',
                category: 'all',
              },
            ].map((metal, idx) => (
              <TouchableOpacity
                key={idx}
                style={styles.metalRow}
                onPress={() => router.push('/(tabs)/catalogue')}
              >
                <View style={styles.metalRowInfo}>
                  <Text style={styles.metalRowTitle}>{metal.title}</Text>
                  <Text style={styles.metalRowSub}>{metal.subtitle}</Text>
                </View>
                <ChevronRight size={16} color={Colors.textMuted} />
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Live Rates Preview */}
        {rates.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <TrendingUp size={17} color={Colors.goldDark} />
                <Text style={styles.sectionTitle}>Live Bullion Rates</Text>
              </View>
              <Text style={styles.liveBadge}>LIVE</Text>
            </View>

            <View style={styles.ratesContainer}>
              {rates.slice(0, 4).map((rate) => (
                <View key={rate.id} style={styles.rateItem}>
                  <Text style={styles.rateMetal}>{rate.metal}</Text>
                  <Text style={styles.ratePrice}>
                    ₹{rate.displayRate.toLocaleString('en-IN')}{rateUnitLabel(rate.displayUnit)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Store & Contact Information */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <Store size={17} color={Colors.goldDark} />
              <Text style={styles.sectionTitle}>Showroom & Support</Text>
            </View>
          </View>

          <View style={styles.infoCard}>
            {showrooms.length > 0 ? (
              showrooms.map((b) => {
                const address = [b.address, b.city].filter(Boolean).join(', ');
                const mapLink =
                  b.map_url ||
                  (b.latitude != null && b.longitude != null
                    ? `https://www.google.com/maps/search/?api=1&query=${b.latitude},${b.longitude}`
                    : address
                      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.name}, ${address}`)}`
                      : null);
                const phone = (b.phone || '').replace(/[^\d+]/g, '');
                return (
                  <View key={b.id}>
                    <View style={styles.infoRow}>
                      <Store size={16} color={Colors.goldDark} />
                      <View style={styles.infoTextContainer}>
                        <Text style={styles.infoLabel}>{b.name}</Text>
                        {address ? <Text style={styles.infoValue}>{address}</Text> : null}
                        {b.opening_hours ? <Text style={styles.branchHours}>{b.opening_hours}</Text> : null}
                        {phone || mapLink ? (
                          <View style={styles.branchActions}>
                            {phone ? (
                              <TouchableOpacity style={styles.branchActionBtn} onPress={() => Linking.openURL(`tel:${phone}`)}>
                                <Phone size={13} color={Colors.goldDark} />
                                <Text style={styles.branchActionText}>Call</Text>
                              </TouchableOpacity>
                            ) : null}
                            {mapLink ? (
                              <TouchableOpacity style={styles.branchActionBtn} onPress={() => Linking.openURL(mapLink)}>
                                <MapPin size={13} color={Colors.goldDark} />
                                <Text style={styles.branchActionText}>Directions</Text>
                              </TouchableOpacity>
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                    </View>
                    <View style={styles.infoDivider} />
                  </View>
                );
              })
            ) : (
              <>
                <View style={styles.infoRow}>
                  <Store size={16} color={Colors.goldDark} />
                  <View style={styles.infoTextContainer}>
                    <Text style={styles.infoLabel}>Our Showrooms</Text>
                    <Text style={styles.infoValue}>SARA Gandevikar Jewellers, Vadodara, Gujarat</Text>
                  </View>
                </View>
                <View style={styles.infoDivider} />
              </>
            )}

            <View style={styles.infoRow}>
              <Clock size={16} color={Colors.goldDark} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>Store Hours</Text>
                <Text style={styles.infoValue}>
                  Mon - Sun: 10:30 AM - 8:30 PM (Open 7 Days)
                </Text>
              </View>
            </View>

            <View style={styles.infoDivider} />

            <TouchableOpacity style={styles.infoRow} onPress={handleCall}>
              <Phone size={16} color={Colors.goldDark} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>Call Showroom</Text>
                <Text style={[styles.infoValue, { color: Colors.goldDark, fontWeight: '600' }]}>
                  +91 99133 87779
                </Text>
              </View>
              <ChevronRight size={16} color={Colors.textMuted} />
            </TouchableOpacity>

            <View style={styles.infoDivider} />

            <TouchableOpacity style={styles.infoRow} onPress={handleOpenWhatsApp}>
              <MessageCircle size={16} color="#15803D" />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>WhatsApp Concierge</Text>
                <Text style={[styles.infoValue, { color: '#15803D', fontWeight: '600' }]}>
                  Chat with Jewellery Expert
                </Text>
              </View>
              <ChevronRight size={16} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Trust Badges */}
        <View style={styles.trustSection}>
          <View style={styles.trustItem}>
            <ShieldCheck size={18} color={Colors.goldDark} />
            <Text style={styles.trustText}>100% BIS Hallmarked</Text>
          </View>
          <View style={styles.trustItem}>
            <Award size={18} color={Colors.goldDark} />
            <Text style={styles.trustText}>IGI Certified Diamonds</Text>
          </View>
          <View style={styles.trustItem}>
            <Sparkles size={18} color={Colors.goldDark} />
            <Text style={styles.trustText}>Lifetime Exchange</Text>
          </View>
        </View>

        {/* App Version */}
        <View style={styles.footerNote}>
          <Text style={styles.footerText}>SARA Gandevikar Jewellers App v1.0.0</Text>
          <Text style={styles.footerSubText}>Purity • Trust • Craftsmanship</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  brandCard: {
    backgroundColor: Colors.primaryDark,
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(197, 160, 89, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    marginBottom: 10,
  },
  brandBadgeText: {
    color: Colors.goldLight,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  brandTitle: {
    color: '#FFF',
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  brandSubtitle: {
    color: Colors.goldLight,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
    marginBottom: 8,
  },
  brandTagline: {
    color: Colors.textLight,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 17,
  },
  quickGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  quickCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  quickIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  quickCardLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 2,
  },
  quickCardSub: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  section: {
    marginBottom: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  viewAllText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.goldDark,
  },
  liveBadge: {
    fontSize: 9,
    fontWeight: '700',
    color: '#FFF',
    backgroundColor: Colors.error,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  categoryList: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    overflow: 'hidden',
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  categoryRowText: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.text,
  },
  metalList: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    overflow: 'hidden',
  },
  metalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  metalRowInfo: {
    flex: 1,
  },
  metalRowTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
    marginBottom: 2,
  },
  metalRowSub: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  ratesContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  rateItem: {
    width: '48%',
    backgroundColor: Colors.surface,
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  rateMetal: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 4,
  },
  ratePrice: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  infoCard: {
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  infoTextContainer: {
    flex: 1,
  },
  branchHours: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 3,
  },
  branchActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  branchActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  branchActionText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.goldDark,
  },
  infoLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 13,
    color: Colors.text,
    lineHeight: 18,
  },
  infoDivider: {
    height: 1,
    backgroundColor: Colors.borderLight,
    marginVertical: 4,
  },
  trustSection: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: 20,
  },
  trustItem: {
    alignItems: 'center',
    gap: 4,
  },
  trustText: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  footerNote: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  footerText: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  footerSubText: {
    fontSize: 10,
    color: Colors.textLight,
    marginTop: 2,
  },
});

