import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { Colors } from '../theme/colors';
import { Heart, ShieldCheck } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { Product } from '../types';
import { useFavouritesStore } from '../store/useFavouritesStore';
import { purityLabel } from '../utils/purityLabel';


interface ProductCardProps {
  product: Product;
  viewMode?: 'grid' | 'list';
  columns?: 2 | 3;
  style?: object;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  viewMode = 'grid',
  columns = 2,
  style,
}) => {
  const router = useRouter();
  const toggleFavourite = useFavouritesStore((s) => s.toggleFavourite);
  const isFav = useFavouritesStore((s) => s.isFavourite(product.id));



  const handlePress = () => {
    router.push(`/product/${product.id}`);
  };

  const { width: windowWidth } = useWindowDimensions();
  const width3Col = windowWidth > 0 ? (windowWidth - 32 - 24) / 3 : 110;

  const isGrid = viewMode === 'grid';
  const is3Col = isGrid && columns === 3;

  const cardStyle = isGrid
    ? is3Col
      ? [styles.cardGrid3, { width: width3Col }]
      : styles.cardGrid
    : styles.cardList;

  const imageStyle = isGrid
    ? is3Col
      ? styles.imageContainerGrid3
      : styles.imageContainerGrid
    : styles.imageContainerList;

  return (
    <TouchableOpacity
      style={[styles.card, cardStyle, style]}
      activeOpacity={0.88}
      onPress={handlePress}
    >
      {/* Product Image Container */}
      <View style={imageStyle}>
        <Image
          source={{ uri: product.images[0] }}
          style={styles.image}
          contentFit="cover"
          transition={200}
          cachePolicy="memory-disk"
        />

        {/* Purity & Hallmark Badge */}
        <View style={styles.badgeContainer}>
          <View style={styles.purityBadge}>
            <ShieldCheck size={11} color={Colors.goldDark} />
            <Text style={styles.purityText}>
              {product.material === 'DIAMOND' ? 'Diamond' : purityLabel(product.purity, product.material)}
            </Text>
          </View>
        </View>

        {/* Action Buttons Overlay */}
        <View style={styles.floatingActions}>
          <TouchableOpacity
            style={styles.actionCircle}
            onPress={(e) => {
              e.stopPropagation();
              toggleFavourite(product);
            }}
            accessibilityLabel="Favourite"
          >
            <Heart
              size={16}
              color={isFav ? Colors.error : Colors.textSecondary}
              fill={isFav ? Colors.error : 'transparent'}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Product Info */}
      <View style={isGrid ? styles.infoGrid : styles.infoList}>
        <View style={styles.metaRow}>
          <Text style={styles.skuText}>SKU: {product.sku}</Text>
          {!!product.grossWeight && (
            <Text style={styles.weightText}>{product.grossWeight}g</Text>
          )}
        </View>

        <Text style={styles.productName} numberOfLines={2}>
          {product.name}
        </Text>


      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  cardGrid: {
    flex: 1,
    margin: 5,
    maxWidth: '48%',
  },
  cardGrid3: {
    margin: 4,
  },
  cardList: {
    flexDirection: 'row',
    marginBottom: 12,
    marginHorizontal: 16,
  },
  imageContainerGrid: {
    width: '100%',
    height: 150,
    backgroundColor: '#F5F5F3',
    position: 'relative',
  },
  imageContainerGrid3: {
    width: '100%',
    height: 110,
    backgroundColor: '#F5F5F3',
    position: 'relative',
  },
  imageContainerList: {
    width: 120,
    height: 120,
    backgroundColor: '#F5F5F3',
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  badgeContainer: {
    position: 'absolute',
    top: 8,
    left: 8,
  },
  purityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 0.5,
    borderColor: Colors.goldBorder,
  },
  purityText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.goldDark,
  },
  floatingActions: {
    position: 'absolute',
    top: 8,
    right: 8,
  },
  actionCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 0px 4px rgba(0, 0, 0, 0.1)',
    elevation: 2,
  },
  infoGrid: {
    padding: 10,
  },
  infoList: {
    flex: 1,
    padding: 12,
    justifyContent: 'space-between',
  },
  metaRow: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    marginBottom: 4,
    gap: 2,
  },
  skuText: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textMuted,
    letterSpacing: 0.5,
  },
  weightText: {
    fontSize: 10,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  productName: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
    lineHeight: 18,
    minHeight: 36,
  },

});
