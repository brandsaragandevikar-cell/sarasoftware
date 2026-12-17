import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Image,
} from 'react-native';
import { Colors } from '../../theme/colors';
import { Header } from '../../components/Header';
import { SaraLoader } from '../../components/SaraLoader';
import { RatesBanner } from '../../components/RatesBanner';
import { ProductCard } from '../../components/ProductCard';
import { SignatureCollectionBanner } from '../../components/SignatureCollectionBanner';
import { HeroBannerSlider } from '../../components/HeroBannerSlider';
import { SchemeBannerSlider } from '../../components/SchemeBannerSlider';
import { SchemePromoBanners } from '../../components/SchemePromoBanners';
import { CategorySection } from '../../components/CategorySection';
import { VirasatVideoSection } from '../../components/VirasatVideoSection';
import { ShopByCategoryGrid } from '../../components/ShopByCategoryGrid';
import { useQuery } from '@tanstack/react-query';
import { productsApi } from '../../services/productsApi';

import { useRouter } from 'expo-router';
import {
  Shield,
  Award,
  Sparkles,
  MapPin,
  Clock,
  Phone,
  CircleDollarSign,
} from 'lucide-react-native';

const SERVICES = [
  {
    id: 'digi-gold',
    name: 'Digi Gold & Silver',
    image: require('../../../assets/images/01_Digi_Gold_and_Silver_Icon.png'),
    route: '/digi-gold',
  },
  {
    id: 'gold-sip',
    name: 'Gold SIP',
    image: require('../../../assets/images/02_Gold_SIP_Icon.png'),
    route: '/gold-sip',
  },
  {
    id: 'gift-voucher',
    name: 'Gift Voucher',
    image: require('../../../assets/images/03_Gift_Voucher_Icon.png'),
    route: '/gift-voucher',
  },
  {
    id: 'gold-rate-booking',
    name: 'Gold Rate Booking',
    image: require('../../../assets/images/04_Gold_Rate_Booking_Icon.png'),
    route: '/gold-rate-booking',
  },
];

export default function HomeScreen() {
  const router = useRouter();

  const {
    data: rates = [],
    isLoading: ratesLoading,
    refetch: refetchRates,
  } = useQuery({
    queryKey: ['liveRates'],
    queryFn: productsApi.getLiveRates,
  });

  const {
    data: featuredProductsRaw = [],
    isLoading: featuredLoading,
    isError: featuredError,
    refetch: refetchFeatured,
  } = useQuery({
    queryKey: ['products', 'featured'],
    queryFn: () => productsApi.getProducts({ sort: 'featured' }),
  });

  const {
    data: newestProductsRaw = [],
    isLoading: newestLoading,
    refetch: refetchNewest,
  } = useQuery({
    queryKey: ['products', 'newest'],
    queryFn: () => productsApi.getProducts(),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: productsApi.getCategories,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  let featuredProducts = featuredProductsRaw.filter((p) => p.isFeatured);
  if (featuredProducts.length === 0) {
    featuredProducts = featuredProductsRaw.slice(0, 6); // Fallback to first 6 products if none are featured
  } else {
    featuredProducts = featuredProducts.slice(0, 6);
  }

  let newArrivals = newestProductsRaw.slice(0, 6);

  const onRefresh = () => {
    refetchRates();
    refetchFeatured();
    refetchNewest();
  };

  return (
    <View style={styles.screen}>
      <Header />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={ratesLoading || featuredLoading || newestLoading}
            onRefresh={onRefresh}
            tintColor={Colors.goldDark}
          />
        }
      >
        {/* Live Bullion Rates Ticker */}
        <RatesBanner rates={rates} />

        {/* Hero Auto Slider */}
        <HeroBannerSlider
          onSlidePress={() => router.push('/(tabs)/catalogue')}
        />


        {/* Services Quick Icons Row (1, 2, 3, 4) */}
        <View style={styles.servicesRow}>
          {SERVICES.map((service) => (
            <TouchableOpacity
              key={service.id}
              style={styles.serviceItem}
              onPress={() => router.push(service.route as any)}
              activeOpacity={0.82}
              accessibilityLabel={service.name}
            >
              <Image
                source={service.image}
                style={styles.serviceIconImage}
                resizeMode="contain"
              />
            </TouchableOpacity>
          ))}
        </View>

        {/* Featured Jewellery Grid */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>FEATURED MASTERPIECES</Text>
            <Text style={styles.sectionSubtitle}>Handpicked regal jewellery designs</Text>
          </View>
          <TouchableOpacity onPress={() => router.push('/(tabs)/catalogue')}>
            <Text style={styles.viewAllText}>See All</Text>
          </TouchableOpacity>
        </View>

        {featuredLoading ? (
          <SaraLoader compact message="Curating luxury jewellery..." />
        ) : featuredError && featuredProducts.length === 0 ? (
          <SaraLoader
            compact
            animated={false}
            message="Couldn't load jewellery right now."
            onRetry={onRefresh}
          />
        ) : (
          <View style={styles.productsGrid3}>
            {featuredProducts.map((item) => (
              <ProductCard key={item.id} product={item} viewMode="grid" columns={3} />
            ))}
          </View>
        )}

        {/* Scheme Banners Auto-Slider (before Royal Heritage section) */}
        <SchemeBannerSlider />

        {/* Collections Spotlight Banner */}
        <SignatureCollectionBanner onPress={() => router.push('/(tabs)/catalogue')} />

        {/* New Arrivals Section */}
        {newArrivals.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>NEW ARRIVALS</Text>
                <Text style={styles.sectionSubtitle}>Fresh designs added this week</Text>
              </View>
              <TouchableOpacity onPress={() => router.push('/(tabs)/catalogue')}>
                <Text style={styles.viewAllText}>See All</Text>
              </TouchableOpacity>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.productsSlider}>
              {newArrivals.map((item) => (
                <ProductCard key={item.id} product={item} viewMode="grid" columns={3} />
              ))}
            </ScrollView>
          </>
        )}

        {/* 2x4 Category Icon Grid after New Arrivals */}
        <ShopByCategoryGrid categories={categories} />

        {/* Virasat by Sara Heritage Video Showcase */}
        <VirasatVideoSection />

        {/* ── All Categories with 6 Products Each ──────────────────────────── */}
        {categories
          .filter((cat) => cat.id !== 'all')
          .map((cat) => (
            <CategorySection
              key={`home-cat-${cat.id}`}
              categoryId={cat.id}
              categoryName={cat.name}
              description={cat.description}
            />
          ))}
        {/* ─────────────────────────────────────────────────────────────────── */}

        {/* Scheme Promotional Banners (Full width cards stacked one by one) */}
        <SchemePromoBanners />

        {/* The SARA Promise / Trust Badges */}
        <View style={styles.trustSection}>
          <Text style={styles.trustHeader}>THE SARA PROMISE</Text>
          <View style={styles.trustGrid}>
            <View style={styles.trustItem}>
              <View style={styles.trustIconWrap}>
                <Shield size={20} color={Colors.goldDark} />
              </View>
              <Text style={styles.trustTitle}>100% BIS Hallmarked</Text>
              <Text style={styles.trustDesc}>Certified 916 & 750 gold purity guarantee</Text>
            </View>
            <View style={styles.trustItem}>
              <View style={styles.trustIconWrap}>
                <Award size={20} color={Colors.goldDark} />
              </View>
              <Text style={styles.trustTitle}>Certified Diamonds</Text>
              <Text style={styles.trustDesc}>100% natural, ethically sourced stones</Text>
            </View>
            <View style={styles.trustItem}>
              <View style={styles.trustIconWrap}>
                <CircleDollarSign size={20} color={Colors.goldDark} />
              </View>
              <Text style={styles.trustTitle}>Transparent Pricing</Text>
              <Text style={styles.trustDesc}>Live gold rate & clear making charge breakup</Text>
            </View>
            <View style={styles.trustItem}>
              <View style={styles.trustIconWrap}>
                <Sparkles size={20} color={Colors.goldDark} />
              </View>
              <Text style={styles.trustTitle}>Lifetime Exchange</Text>
              <Text style={styles.trustDesc}>Assurance on gold and diamond buyback</Text>
            </View>
          </View>
        </View>

        {/* Showroom Visit Section */}
        <View style={styles.showroomCard}>
          <View style={styles.showroomHeader}>
            <MapPin size={18} color={Colors.goldDark} />
            <Text style={styles.showroomTitle}>VISIT OUR SHOWROOMS</Text>
          </View>
          <Text style={styles.showroomName}>SARA Gandevikar Jewellers</Text>
          <Text style={styles.showroomAddress}>
            Dandia Bazar {'&'} Waghodia Road, Vadodara, Gujarat, India
          </Text>
          <View style={styles.showroomMeta}>
            <View style={styles.metaItem}>
              <Clock size={13} color={Colors.textSecondary} />
              <Text style={styles.metaText}>10:30 AM – 8:30 PM (All Days)</Text>
            </View>
            <View style={styles.metaItem}>
              <Phone size={13} color={Colors.textSecondary} />
              <Text style={styles.metaText}>+91 99133 87779</Text>
            </View>
          </View>
        </View>

        <View style={{ height: 30 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: 20,
    marginTop: 24,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primaryDark,
    letterSpacing: 1.5,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  viewAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.goldDark,
  },
  categoryScroll: {
    paddingHorizontal: 16,
    gap: 12,
  },
  categoryCard: {
    alignItems: 'center',
    width: 78,
  },
  categoryIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    boxShadow: '0px 0px 6px rgba(0, 0, 0, 0.04)',
    elevation: 1,
  },
  categoryName: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.text,
    textAlign: 'center',
  },
  productsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 10,
  },
  productsGrid3: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
  },
  productsSlider: {
    paddingHorizontal: 12,
  },
  trustSection: {
    marginTop: 28,
    paddingHorizontal: 16,
    paddingVertical: 20,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.borderLight,
  },
  trustHeader: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.goldDark,
    letterSpacing: 2,
    textAlign: 'center',
    marginBottom: 16,
  },
  trustGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  trustItem: {
    width: '48%',
    alignItems: 'center',
    padding: 10,
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: 10,
  },
  trustIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(197, 160, 89, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  trustTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
    textAlign: 'center',
    marginBottom: 2,
  },
  trustDesc: {
    fontSize: 10,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 14,
  },
  showroomCard: {
    marginHorizontal: 16,
    marginTop: 20,
    padding: 16,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  showroomHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  showroomTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.goldDark,
    letterSpacing: 1.5,
  },
  showroomName: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 2,
  },
  showroomAddress: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginBottom: 12,
  },
  showroomMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  servicesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginTop: 18,
    marginBottom: 8,
  },
  serviceItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  serviceIconImage: {
    width: '100%',
    aspectRatio: 1,
    maxWidth: 78,
    maxHeight: 78,
  },
});
