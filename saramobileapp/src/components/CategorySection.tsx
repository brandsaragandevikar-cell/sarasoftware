import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Colors } from '../theme/colors';
import { productsApi } from '../services/productsApi';
import { ProductCard } from './ProductCard';
import { ChevronRight } from 'lucide-react-native';

interface CategorySectionProps {
  /** The category slug / id used to filter products */
  categoryId: string;
  /** Human-readable display name shown in the section header */
  categoryName: string;
  /** Short description from the CMS; a generic line is shown when it is empty */
  description?: string;
}

/**
 * Displays a section header (category name + "See All" button) followed by
 * up to 6 products for that category in a 2-column grid.
 *
 * Fetches its own products independently so the home page query is unaffected.
 */
export const CategorySection: React.FC<CategorySectionProps> = ({
  categoryId,
  categoryName,
  description,
}) => {
  const router = useRouter();

  const { data: products = [], isLoading } = useQuery({
    queryKey: ['homeCategory', categoryId],
    queryFn: () => productsApi.getProducts({ category: categoryId }),
    staleTime: 2 * 60 * 1000, // 2 minutes — aggressive enough for home page freshness
  });

  const { width: windowWidth } = useWindowDimensions();

  // Skip rendering entirely when a category has no products
  if (!isLoading && products.length === 0) return null;

  const displayProducts = products.slice(0, 6);

  // Responsive column calculation for Web and Mobile
  const numColumns =
    windowWidth >= 1200 ? 6 : windowWidth >= 800 ? 4 : windowWidth >= 550 ? 3 : 2;
  const gap = 8;
  const horizontalPadding = 32; // 16px each side
  const availableWidth = windowWidth > 0 ? windowWidth - horizontalPadding : 360;
  const cardWidth = Math.floor((availableWidth - (numColumns - 1) * gap) / numColumns);

  const handleSeeAll = () => {
    router.push(`/(tabs)/catalogue?category=${categoryId}` as any);
  };

  return (
    <View style={styles.container}>
      {/* Section Header */}
      <View style={styles.header}>
        <View style={styles.titleGroup}>
          <Text style={styles.title} numberOfLines={1}>
            {categoryName.toUpperCase()}
          </Text>
          <Text style={styles.subtitle} numberOfLines={2}>
            {description || `${categoryName} jewellery designs`}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.seeAllBtn}
          onPress={handleSeeAll}
          accessibilityLabel={`See all ${categoryName} products`}
          accessibilityRole="button"
        >
          <Text style={styles.seeAllText}>See All</Text>
          <ChevronRight size={14} color={Colors.secondary} />
        </TouchableOpacity>
      </View>

      {/* Products Grid */}
      {isLoading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator size="small" color={Colors.secondary} />
        </View>
      ) : (
        <View style={styles.grid}>
          {displayProducts.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              viewMode="grid"
              style={[styles.card, { width: cardWidth, maxWidth: cardWidth }]}
            />
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginTop: 24,
    marginBottom: 12,
  },
  titleGroup: {
    flex: 1,
    marginRight: 12,
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primaryDark,
    letterSpacing: 1.5,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  seeAllText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.goldDark,
  },
  loaderWrap: {
    height: 100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    gap: 8,
  },
  card: {
    flex: 0,
    margin: 0,
  },
});
