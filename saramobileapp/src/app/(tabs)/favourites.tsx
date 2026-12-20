import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
} from 'react-native';
import { Image } from 'expo-image';
import { Colors, FontFamily } from '../../theme/colors';
import { Header } from '../../components/Header';
import { useFavouritesStore } from '../../store/useFavouritesStore';
import { useCompareStore } from '../../store/useCompareStore';
import { useRouter } from 'expo-router';
import { Heart, Trash2, Scale, ArrowRight, Sparkles } from 'lucide-react-native';
import { purityLabel } from '../../utils/purityLabel';

export default function FavouritesScreen() {
  const router = useRouter();
  const favourites = useFavouritesStore((s) => s.favourites);
  const toggleFavourite = useFavouritesStore((s) => s.toggleFavourite);
  const clearFavourites = useFavouritesStore((s) => s.clearFavourites);

  const addToCompare = useCompareStore((s) => s.addToCompare);
  const isInCompare = useCompareStore((s) => s.isInCompare);

  return (
    <View style={styles.screen}>
      <Header />

      <View style={styles.topRow}>
        <View>
          <Text style={styles.title}>My Wishlist</Text>
          <Text style={styles.subtitle}>
            {favourites.length} {favourites.length === 1 ? 'saved piece' : 'saved pieces'}
          </Text>
        </View>

        {favourites.length > 0 && (
          <TouchableOpacity onPress={clearFavourites} style={styles.clearAllBtn}>
            <Trash2 size={14} color={Colors.error} />
            <Text style={styles.clearAllText}>Clear All</Text>
          </TouchableOpacity>
        )}
      </View>

      {favourites.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconCircle}>
            <Heart size={44} color={Colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>Your Wishlist is Empty</Text>
          <Text style={styles.emptySubtitle}>
            Explore our handcrafted 22K Gold & Solitaire jewellery and tap the heart icon to save your favorites.
          </Text>
          <TouchableOpacity
            style={styles.browseBtn}
            onPress={() => router.push('/(tabs)/catalogue')}
          >
            <Sparkles size={16} color="#FFF" />
            <Text style={styles.browseBtnText}>Explore Catalogue</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={favourites}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const inComp = isInCompare(item.id);
            return (
              <TouchableOpacity
                style={styles.favCard}
                activeOpacity={0.88}
                onPress={() =>
                  router.push({
                    pathname: '/product/[id]',
                    params: { id: item.id },
                  })
                }
              >
                <Image
                  source={{ uri: item.images[0] }}
                  style={styles.favImage}
                  contentFit="cover"
                  transition={200}
                  cachePolicy="memory-disk"
                />

                <View style={styles.favInfo}>
                  <View style={styles.metaRow}>
                    <Text style={styles.purityBadge}>{purityLabel(item.purity, item.material)}</Text>
                    <Text style={styles.skuText}>SKU: {item.sku}</Text>
                  </View>

                  <Text style={styles.nameText} numberOfLines={2}>
                    {item.name}
                  </Text>

                  <Text style={styles.priceText}>
                    {item.price > 0 ? `₹${item.price.toLocaleString('en-IN')}` : 'Price on Request'}
                  </Text>

                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={[styles.compareBtn, inComp && styles.compareBtnActive]}
                      onPress={(e) => {
                        e.stopPropagation();
                        addToCompare(item);
                      }}
                    >
                      <Scale size={13} color={inComp ? '#FFF' : Colors.goldDark} />
                      <Text style={[styles.compareBtnText, inComp && styles.compareBtnTextActive]}>
                        {inComp ? 'Comparing' : 'Compare'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.removeBtn}
                      onPress={(e) => {
                        e.stopPropagation();
                        toggleFavourite(item);
                      }}
                    >
                      <Trash2 size={15} color={Colors.error} />
                    </TouchableOpacity>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 10,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  title: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700',
    color: Colors.text,
  },
  subtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  clearAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: '#FEF2F2',
  },
  clearAllText: {
    fontSize: 11,
    color: Colors.error,
    fontWeight: '600',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 36,
    gap: 12,
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(197, 160, 89, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.primaryDark,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  browseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 25,
    marginTop: 12,
  },
  browseBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFF',
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  favCard: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  favImage: {
    width: 110,
    height: 110,
    backgroundColor: '#F5F5F3',
  },
  favInfo: {
    flex: 1,
    padding: 12,
    justifyContent: 'space-between',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  purityBadge: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.goldDark,
    backgroundColor: 'rgba(197, 160, 89, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  skuText: {
    fontSize: 10,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  nameText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
    lineHeight: 18,
    marginTop: 2,
  },
  priceText: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.primaryDark,
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  compareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
    backgroundColor: Colors.surfaceSecondary,
  },
  compareBtnActive: {
    backgroundColor: Colors.goldDark,
    borderColor: Colors.goldDark,
  },
  compareBtnText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.goldDark,
  },
  compareBtnTextActive: {
    color: '#FFF',
  },
  removeBtn: {
    padding: 6,
    borderRadius: 6,
    backgroundColor: '#FEF2F2',
  },
});
