import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Linking,
  FlatList,
  useWindowDimensions,
} from 'react-native';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { Colors, FontFamily } from '../../theme/colors';
import { SaraLoader } from '../../components/SaraLoader';
import { useQuery } from '@tanstack/react-query';
import { productsApi } from '../../services/productsApi';
import { useFavouritesStore } from '../../store/useFavouritesStore';
import { ProductCard } from '../../components/ProductCard';

import {
  Heart,
  ShieldCheck,
  MapPin,
  CheckCircle2,
  PhoneCall,
} from 'lucide-react-native';
import { purityLabel } from '../../utils/purityLabel';

/** Width of each card in horizontal scroll sections */
const HORIZONTAL_CARD_WIDTH = 160;

const getBoughtTogetherCategories = (category: string) => {
  const cat = category?.toLowerCase() || '';
  if (cat.includes('chain')) return ['pendant', 'ring'];
  if (cat.includes('necklace')) return ['earrings', 'bracelet'];
  if (cat.includes('earring')) return ['necklace', 'ring'];
  return ['ring', 'bracelet'];
};

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const gridCardWidth = windowWidth > 0 ? (windowWidth - 32 - 8) / 2 : 160;

  const [selectedImageIndex, setSelectedImageIndex] = useState(0);


  const { data: product, isLoading, isError, refetch } = useQuery({
    queryKey: ['product', id],
    queryFn: () => productsApi.getProductById(id || ''),
    enabled: !!id,
  });

  const toggleFavourite = useFavouritesStore((s) => s.toggleFavourite);
  const isFav = useFavouritesStore((s) => (product ? s.isFavourite(product.id) : false));

  const { data: similarProducts } = useQuery({
    queryKey: ['similarProducts'],
    queryFn: () => productsApi.getProducts(),
  });

  const boughtTogetherCategories = product ? getBoughtTogetherCategories(product.category) : [];
  const { data: boughtTogetherProducts } = useQuery({
    queryKey: ['boughtTogether', boughtTogetherCategories],
    queryFn: async () => {
      const res1 = await productsApi.getProducts({ category: boughtTogetherCategories[0] });
      const res2 = await productsApi.getProducts({ category: boughtTogetherCategories[1] });
      return [...(res1 || []), ...(res2 || [])].slice(0, 4);
    },
    enabled: !!product,
  });

  const { data: youMayAlsoLike } = useQuery({
    queryKey: ['youMayAlsoLike', product?.id],
    queryFn: () => productsApi.getRecommendations(product!.id),
    enabled: !!product,
  });

  if (isLoading) {
    return <SaraLoader message="Fetching certified details..." style={{ backgroundColor: Colors.background }} />;
  }

  if (isError) {
    return (
      <SaraLoader
        animated={false}
        message="Couldn't load this jewellery right now. Please check your connection."
        onRetry={() => void refetch()}
        style={{ backgroundColor: Colors.background }}
      />
    );
  }

  if (!product) {
    return (
      <View style={styles.notFoundContainer}>
        <Text style={styles.notFoundTitle}>Jewellery Not Found</Text>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backButtonText}>Return to Catalogue</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleInquire = () => {
    const weightStr = product.grossWeight > 0 ? `, ${product.grossWeight}g` : '';
    const message = `Hello SARA Gandevikar Jewellers, I am inquiring about the ${product.name} (SKU: ${product.sku}, ${purityLabel(product.purity, product.material)}${weightStr}).`;
    const url = `https://wa.me/919913387779?text=${encodeURIComponent(message)}`;
    Linking.openURL(url);
  };

  const renderHeader = () => (
    <>
      {/* Main Image Gallery */}
      <View style={styles.gallerySection}>
        <Image
          source={{ uri: product.images[selectedImageIndex] || product.images[0] }}
          style={styles.mainImage}
          contentFit="cover"
          transition={200}
          cachePolicy="memory-disk"
        />

        {/* Thumbnail Strip */}
        {product.images.length > 1 && (
          <View style={styles.thumbnailStrip}>
            {product.images.map((img, index) => (
              <TouchableOpacity
                key={index}
                style={[
                  styles.thumbnailWrap,
                  selectedImageIndex === index && styles.thumbnailActive,
                ]}
                onPress={() => setSelectedImageIndex(index)}
              >
                <Image
                  source={{ uri: img }}
                  style={styles.thumbnailImg}
                  contentFit="cover"
                  transition={150}
                  cachePolicy="memory-disk"
                />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {/* Product Heading & Badges */}
      <View style={styles.contentSection}>
        <View style={styles.badgeRow}>
          <View style={styles.hallmarkBadge}>
            <ShieldCheck size={13} color={Colors.goldDark} />
            <Text style={styles.hallmarkText}>{purityLabel(product.purity, product.material)} Certified</Text>
          </View>
          {product.grossWeight > 0 && (
            <View style={styles.weightBadge}>
              <Text style={styles.weightText}>⚖ {product.grossWeight}g gross</Text>
            </View>
          )}
          <Text style={styles.skuBadge}>SKU: {product.sku}</Text>
          {product.collection && (
            <Text style={styles.collectionBadge}>{product.collection}</Text>
          )}
        </View>

        <Text style={styles.titleText}>{product.name}</Text>
        <Text style={styles.descText}>{product.description}</Text>

        {/* Weight Details */}
        {(product.grossWeight > 0 || product.netWeight > 0) && (
          <View style={styles.weightSection}>
            <Text style={styles.sectionHeading}>WEIGHT DETAILS</Text>
            {product.grossWeight > 0 && (
              <View style={styles.specRow}>
                <Text style={styles.specLabel}>Gross Weight</Text>
                <Text style={styles.specVal}>{product.grossWeight} g</Text>
              </View>
            )}
            {product.netWeight > 0 && (
              <View style={styles.specRow}>
                <Text style={styles.specLabel}>Net Weight</Text>
                <Text style={styles.specVal}>{product.netWeight} g</Text>
              </View>
            )}
          </View>
        )}

        {/* Branch Availability */}
        <View style={styles.branchSection}>
          <Text style={styles.sectionHeading}>STORE AVAILABILITY</Text>
          {product.soldOut && (
            <View style={styles.soldOutBanner}>
              <Text style={styles.soldOutText}>This design is unavailable at our showroom right now. Ask us for similar designs.</Text>
            </View>
          )}
          {product.branchAvailability?.map((branch) => (
            <View key={branch.branchId} style={styles.branchCard}>
              <View style={styles.branchInfo}>
                <View style={styles.branchTitleRow}>
                  <MapPin size={14} color={Colors.goldDark} />
                  <Text style={styles.branchName}>{branch.branchName}</Text>
                </View>
                <Text style={styles.branchCity}>{branch.city}</Text>
              </View>
              <View style={styles.branchStatus}>
                <CheckCircle2 size={14} color={Colors.success} />
                <Text style={product.soldOut ? styles.soldOutText : styles.inStockText}>
                  {product.soldOut ? 'Unavailable' : `In Stock (${branch.quantity})`}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      {/* Similar Products */}
      {similarProducts && similarProducts.length > 0 && (
        <View style={styles.horizontalSection}>
          <Text style={[styles.sectionHeading, { paddingHorizontal: 20 }]}>SIMILAR PRODUCTS</Text>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={similarProducts.slice(0, 10)}
            renderItem={({ item }) => (
              <ProductCard
                product={item}
                style={styles.horizontalCard}
              />
            )}
            keyExtractor={(item) => item.id + '_similar'}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
          />
        </View>
      )}

      {/* Bought Together */}
      {boughtTogetherProducts && boughtTogetherProducts.length > 0 && (
        <View style={styles.horizontalSection}>
          <Text style={[styles.sectionHeading, { paddingHorizontal: 20 }]}>FREQUENTLY BOUGHT TOGETHER</Text>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={boughtTogetherProducts}
            renderItem={({ item }) => (
              <ProductCard
                product={item}
                style={styles.horizontalCard}
              />
            )}
            keyExtractor={(item) => item.id + '_bought'}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
          />
        </View>
      )}

      {/* You May Also Like Header */}
      {youMayAlsoLike && youMayAlsoLike.length > 0 && (
        <View style={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 10 }}>
          <Text style={styles.sectionHeading}>YOU MAY ALSO LIKE</Text>
        </View>
      )}
    </>
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: product.sku,
          headerRight: () => (
            <TouchableOpacity
              onPress={() => toggleFavourite(product)}
              style={styles.headerHeartBtn}
            >
              <Heart
                size={22}
                color={isFav ? Colors.error : Colors.textSecondary}
                fill={isFav ? Colors.error : 'transparent'}
              />
            </TouchableOpacity>
          ),
        }}
      />

      <FlatList
        data={youMayAlsoLike || []}
        renderItem={({ item }) => (
          <ProductCard
            product={item}
            style={[styles.gridCard, { width: gridCardWidth, maxWidth: gridCardWidth }]}
          />
        )}
        keyExtractor={(item) => item.id + '_yml'}
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        ListHeaderComponent={renderHeader}
        contentContainerStyle={{ paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
        onEndReached={() => {
          // Extend with pagination params when API supports it
        }}
        onEndReachedThreshold={0.5}
      />

      {/* Bottom Sticky Action Bar */}
      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.inquireButton} onPress={handleInquire}>
          <PhoneCall size={16} color="#FFF" />
          <Text style={styles.inquireButtonText}>Inquire with Showroom</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    color: Colors.goldDark,
    fontWeight: '600',
  },
  notFoundContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    gap: 12,
  },
  notFoundTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  backButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    backgroundColor: Colors.goldLight,
    borderRadius: 20,
  },
  backButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  headerHeartBtn: {
    padding: 8,
  },
  gallerySection: {
    backgroundColor: '#F5F5F3',
    alignItems: 'center',
  },
  mainImage: {
    width: '100%',
    height: 320,
  },
  thumbnailStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 12,
  },
  thumbnailWrap: {
    width: 50,
    height: 50,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  thumbnailActive: {
    borderColor: Colors.goldDark,
  },
  thumbnailImg: {
    width: '100%',
    height: '100%',
  },
  contentSection: {
    padding: 20,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  hallmarkBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(197, 160, 89, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
  },
  hallmarkText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.goldDark,
  },
  weightBadge: {
    backgroundColor: Colors.purpleMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.purple,
  },
  weightText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.purple,
  },
  skuBadge: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  collectionBadge: {
    fontSize: 11,
    color: Colors.textSecondary,
    backgroundColor: Colors.surfaceSecondary,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  titleText: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700',
    color: Colors.primaryDark,
    lineHeight: 26,
    marginBottom: 8,
  },
  descText: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: Colors.textSecondary,
    lineHeight: 20,
    marginBottom: 16,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.goldDark,
    letterSpacing: 1.5,
    marginBottom: 12,
  },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  specLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  specVal: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.text,
  },
  weightSection: {
    backgroundColor: Colors.surface,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
    marginBottom: 12,
  },
  branchSection: {
    backgroundColor: Colors.surface,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  branchCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  branchInfo: {
    flex: 1,
  },
  branchTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  branchName: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.text,
  },
  branchCity: {
    fontSize: 11,
    color: Colors.textMuted,
    marginLeft: 18,
    marginTop: 1,
  },
  branchStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  inStockText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.success,
  },
  soldOutBanner: {
    marginTop: 8,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
  },
  soldOutText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7280',
  },
  horizontalSection: {
    marginTop: 16,
    marginBottom: 8,
  },
  /** Fixed-width card for horizontal scroll rows — overrides the default flex/maxWidth */
  horizontalCard: {
    width: HORIZONTAL_CARD_WIDTH,
    flex: 0,
    maxWidth: HORIZONTAL_CARD_WIDTH,
    margin: 0,
  },
  /** Fixed-width card for the 2-column You May Also Like grid */
  gridCard: {
    flex: 0,
    margin: 0,
  },
  gridRow: {
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 8,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  inquireButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 25,
  },
  inquireButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFF',
  },
});
