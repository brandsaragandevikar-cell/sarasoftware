import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  ScrollView,
  Platform,
} from 'react-native';
import { Colors, FontFamily } from '../../theme/colors';
import { Header } from '../../components/Header';
import { SaraLoader } from '../../components/SaraLoader';
import { ProductCard } from '../../components/ProductCard';
import { useQuery, useInfiniteQuery } from '@tanstack/react-query';
import { productsApi } from '../../services/productsApi';
import { Search, X, LayoutGrid, List, SlidersHorizontal } from 'lucide-react-native';

import { useLocalSearchParams } from 'expo-router';

const PURITY_FILTERS = [
  { id: 'all', label: 'All Metals' },
  { id: '22K', label: '22K Gold' },
  { id: '18K', label: '18K Gold' },
  { id: 'Diamond', label: 'Diamond' },
  { id: 'Platinum', label: 'Platinum' },
  { id: 'Silver', label: 'Silver' },
];

function normalizeCatName(val: string): string {
  return val
    .toLowerCase()
    .trim()
    .replace(/manglasutra/g, 'mangalsutra')
    .replace(/necklase/g, 'necklace')
    .replace(/s$/, '');
}

export default function CatalogueScreen() {
  const params = useLocalSearchParams<{ category?: string; purity?: string }>();
  const [search, setSearch] = useState('');
  const [manualCategory, setManualCategory] = useState<string | null>(null);
  const [manualPurity, setManualPurity] = useState<string | null>(null);
  const [trackedParamCat, setTrackedParamCat] = useState(params.category);
  const [trackedParamPurity, setTrackedParamPurity] = useState(params.purity);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  if (params.category !== trackedParamCat) {
    setTrackedParamCat(params.category);
    setManualCategory(null);
  }
  if (params.purity !== trackedParamPurity) {
    setTrackedParamPurity(params.purity);
    setManualPurity(null);
  }

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: productsApi.getCategories,
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const selectedCategory = useMemo(() => {
    if (manualCategory !== null) return manualCategory;
    if (!params.category || params.category === 'all') return 'all';
    if (categories.length > 0) {
      const targetNorm = normalizeCatName(params.category);
      const matched = categories.find(
        (c) =>
          c.id === params.category ||
          normalizeCatName(c.name) === targetNorm ||
          normalizeCatName(c.name).includes(targetNorm),
      );
      return matched ? matched.id : params.category;
    }
    return params.category;
  }, [manualCategory, params.category, categories]);

  const selectedDescription = categories.find((c) => c.id === selectedCategory)?.description;

  const selectedPurity = manualPurity ?? params.purity ?? 'all';
  const setSelectedCategory = setManualCategory;
  const setSelectedPurity = setManualPurity;

  const {
    data,
    isLoading,
    isError,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['products', selectedCategory, search],
    queryFn: ({ pageParam = 1 }) =>
      productsApi.getProducts({
        category: selectedCategory,
        search: search,
        page: pageParam,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      return lastPage.length === 50 ? allPages.length + 1 : undefined;
    },
  });

  const products = useMemo(() => {
    return data ? data.pages.flat() : [];
  }, [data]);

  const filteredProducts = useMemo(() => {
    if (selectedPurity === 'all') return products;
    return products.filter((p) => {
      const name = p.name.toLowerCase();
      switch (selectedPurity) {
        case '22K':
          return (
            name.includes('22 karat') ||
            name.includes('22k') ||
            name.includes('22 kt') ||
            name.includes('22kt') ||
            (p.purity === '22K' && !name.includes('diamond') && !name.includes('silver') && !name.includes('platinum') && !name.includes('18'))
          );
        case '18K':
          return (
            (name.includes('18k') ||
              name.includes('18 karat') ||
              name.includes('18 kt') ||
              name.includes('18kt') ||
              p.purity === '18K') &&
            !name.includes('diamond') &&
            p.material !== 'DIAMOND'
          );
        case 'Diamond':
          return (
            name.includes('diamond') ||
            p.material === 'DIAMOND' ||
            (p.diamondWeightCarat != null && p.diamondWeightCarat > 0)
          );
        case 'Platinum':
          return name.includes('platinum');
        case 'Silver':
          return (
            name.includes('silver') ||
            p.material === 'SILVER' ||
            p.purity === '925 Silver'
          );
        default:
          return true;
      }
    });
  }, [products, selectedPurity]);

  // If a specific metal filter is selected and 0 matching items exist on current loaded page, auto-fetch next page
  useEffect(() => {
    if (selectedPurity !== 'all' && filteredProducts.length === 0 && hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [selectedPurity, filteredProducts.length, hasNextPage, isFetchingNextPage]);

  const clearFilters = () => {
    setSearch('');
    setSelectedCategory('all');
    setSelectedPurity('all');
  };

  return (
    <View style={styles.screen}>
      <Header />

      {/* Search Bar */}
      <View style={styles.searchSection}>
        <View style={styles.searchBox}>
          <Search size={18} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search jewellery, SKU, collection..."
            placeholderTextColor={Colors.textMuted}
            value={search}
            onChangeText={setSearch}
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')} style={styles.clearBtn}>
              <X size={16} color={Colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Category Pills */}
      <View style={styles.pillsRow}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={categories}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.pillsScroll}
          renderItem={({ item }) => {
            const selectedNorm = normalizeCatName(selectedCategory);
            const itemNorm = normalizeCatName(item.name);
            const isSelected =
              selectedCategory === item.id ||
              (selectedCategory !== 'all' &&
                item.id !== 'all' &&
                (itemNorm === selectedNorm ||
                  itemNorm.includes(selectedNorm) ||
                  selectedNorm.includes(itemNorm)));
            return (
              <TouchableOpacity
                style={[styles.pill, isSelected && styles.pillActive]}
                onPress={() => setSelectedCategory(item.id)}
              >
                <Text style={[styles.pillText, isSelected && styles.pillTextActive]}>
                  {item.name}
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </View>

      {/* Description of the selected category (CMS > Categories) */}
      {selectedDescription ? (
        <Text style={styles.categoryDescription}>{selectedDescription}</Text>
      ) : null}

      {/* Secondary Bar: Count, Purity Filter, and View Toggle */}
      <View style={styles.filterBar}>
        <View style={styles.leftFilterBar}>
          <Text style={styles.resultCount}>
            {filteredProducts.length} {filteredProducts.length === 1 ? 'Design' : 'Designs'}
          </Text>

          {/* Quick Purity Chips */}
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false} 
            style={{ flex: 1 }}
            contentContainerStyle={styles.purityChips}
          >
            {PURITY_FILTERS.map((f) => {
              const active = selectedPurity === f.id;
              return (
                <TouchableOpacity
                  key={f.id}
                  style={[styles.purityChip, active && styles.purityChipActive]}
                  onPress={() => setSelectedPurity(f.id)}
                >
                  <Text style={[styles.purityChipText, active && styles.purityChipTextActive]}>
                    {f.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* View Mode Toggle */}
        <View style={styles.viewToggle}>
          <TouchableOpacity
            style={[styles.toggleBtn, viewMode === 'grid' && styles.toggleBtnActive]}
            onPress={() => setViewMode('grid')}
          >
            <LayoutGrid
              size={16}
              color={viewMode === 'grid' ? Colors.goldDark : Colors.textMuted}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleBtn, viewMode === 'list' && styles.toggleBtnActive]}
            onPress={() => setViewMode('list')}
          >
            <List
              size={16}
              color={viewMode === 'list' ? Colors.goldDark : Colors.textMuted}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Listing */}
      {isLoading || (filteredProducts.length === 0 && isFetchingNextPage) ? (
        <SaraLoader message="Curating luxury jewellery..." />
      ) : isError && filteredProducts.length === 0 ? (
        <SaraLoader
          animated={false}
          message="Couldn't load jewellery right now. Please check your connection."
          onRetry={() => void refetch()}
        />
      ) : filteredProducts.length === 0 ? (
        <View style={styles.emptyContainer}>
          <SlidersHorizontal size={40} color={Colors.goldLight} />
          <Text style={styles.emptyTitle}>No Jewellery Found</Text>
          <Text style={styles.emptySubtitle}>
            Try adjusting your search keywords or filter criteria.
          </Text>
          <TouchableOpacity style={styles.resetBtn} onPress={clearFilters}>
            <Text style={styles.resetBtnText}>Clear All Filters</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          key={viewMode} // Re-render when switching between 1-col list and 2-col grid
          data={filteredProducts}
          numColumns={viewMode === 'grid' ? 2 : 1}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          initialNumToRender={8}
          maxToRenderPerBatch={6}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          onRefresh={refetch}
          refreshing={isLoading && !isFetchingNextPage}
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) {
              fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.5}
          ListFooterComponent={isFetchingNextPage ? <ActivityIndicator size="small" color={Colors.goldDark} style={{ margin: 10 }} /> : null}
          renderItem={({ item }) => (
            <ProductCard product={item} viewMode={viewMode} />
          )}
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
  searchSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: Colors.surface,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  searchInput: {
    fontFamily: FontFamily.regular,
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    color: Colors.text,
  },
  clearBtn: {
    padding: 4,
  },
  pillsRow: {
    backgroundColor: Colors.surface,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  pillsScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  pillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  pillTextActive: {
    color: '#FFF',
  },
  categoryDescription: {
    fontFamily: FontFamily.regular,
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textSecondary,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  filterBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: Colors.background,
  },
  leftFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  resultCount: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  purityChips: {
    flexDirection: 'row',
    gap: 6,
  },
  purityChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  purityChipActive: {
    backgroundColor: Colors.secondaryMuted,
    borderColor: Colors.secondary,
  },
  purityChipText: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  purityChipTextActive: {
    color: Colors.secondary,
  },
  viewToggle: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 2,
  },
  toggleBtn: {
    padding: 5,
    borderRadius: 6,
  },
  toggleBtnActive: {
    backgroundColor: Colors.primaryMuted,
  },
  listContent: {
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 30,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loaderText: {
    fontSize: 13,
    color: Colors.primary,
    fontWeight: '600',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 30,
    gap: 8,
  },
  emptyTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700',
    color: Colors.primary,
    marginTop: 8,
  },
  emptySubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  resetBtn: {
    marginTop: 12,
    paddingHorizontal: 18,
    paddingVertical: 9,
    backgroundColor: Colors.primary,
    borderRadius: 20,
  },
  resetBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFF',
  },
});
