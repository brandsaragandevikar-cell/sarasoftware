import React, { useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
} from 'react-native';
import { Colors, FontFamily } from '../../theme/colors';
import { Header } from '../../components/Header';
import { SaraLoader } from '../../components/SaraLoader';
import { ProductCard } from '../../components/ProductCard';
import { useQuery } from '@tanstack/react-query';
import { productsApi } from '../../services/productsApi';
import {
  Search as SearchIcon,
  X,
  TrendingUp,
  Sparkles,
  LayoutGrid,
  List,
  ArrowRight,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';

const PURITY_FILTERS = [
  { id: 'all', label: 'All Metals' },
  { id: '22K', label: '22K Gold' },
  { id: '18K', label: '18K Gold' },
  { id: 'Diamond', label: 'Diamond' },
  { id: 'Platinum', label: 'Platinum' },
  { id: 'Silver', label: 'Silver' },
];

const POPULAR_SEARCHES = [
  'Gold Necklace',
  'Diamond Ring',
  'Silver Payal',
  '22K Bangle',
  'Gold Chain',
  'Earrings',
  'Lucky',
  'Mangalsutra',
  'Pendant',
  'Silver Kada',
];

export default function SearchScreen() {
  const router = useRouter();
  const inputRef = useRef<TextInput>(null);
  const [search, setSearch] = useState('');
  const [selectedPurity, setSelectedPurity] = useState('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Fetch products matching search query
  const { data: searchResults = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['products', 'search', search],
    queryFn: () => productsApi.getProducts({ search, category: 'all' }),
    enabled: search.trim().length > 0,
    staleTime: 60 * 1000,
  });

  // Fetch categories for explore section
  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: productsApi.getCategories,
    staleTime: 5 * 60 * 1000,
  });

  // Filter products by metal/purity
  const filteredProducts = useMemo(() => {
    if (selectedPurity === 'all') return searchResults;
    return searchResults.filter((p) => {
      const name = p.name.toLowerCase();
      switch (selectedPurity) {
        case '22K':
          return (
            name.includes('22 karat') ||
            name.includes('22k') ||
            name.includes('22 kt') ||
            name.includes('22kt') ||
            (p.purity === '22K' &&
              !name.includes('diamond') &&
              !name.includes('silver') &&
              !name.includes('platinum') &&
              !name.includes('18'))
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
  }, [searchResults, selectedPurity]);

  const handleSelectPopular = (query: string) => {
    setSearch(query);
  };

  const handleSelectCategory = (categoryId: string) => {
    router.push(`/(tabs)/catalogue?category=${categoryId}`);
  };

  const hasSearch = search.trim().length > 0;

  return (
    <View style={styles.screen}>
      <Header />

      {/* Search Input Bar */}
      <View style={styles.searchSection}>
        <View style={styles.searchBox}>
          <SearchIcon size={18} color={Colors.textMuted} />
          <TextInput
            ref={inputRef}
            style={styles.searchInput}
            placeholder="Search jewellery, SKU, collection..."
            placeholderTextColor={Colors.textMuted}
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            autoCorrect={false}
          />
          {hasSearch && (
            <TouchableOpacity
              onPress={() => {
                setSearch('');
                inputRef.current?.focus();
              }}
              style={styles.clearBtn}
              accessibilityLabel="Clear search"
            >
              <X size={16} color={Colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* When active search has text: show results & filters */}
      {hasSearch ? (
        <>
          {/* Secondary Filter Bar */}
          <View style={styles.filterBar}>
            <View style={styles.leftFilterBar}>
              <Text style={styles.resultCount}>
                {filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'Design' : 'Designs'}
              </Text>

              {/* Quick Metal Chips */}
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
                      <Text
                        style={[
                          styles.purityChipText,
                          active && styles.purityChipTextActive,
                        ]}
                      >
                        {f.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* View Mode Toggle */}
            <View style={styles.viewToggleGroup}>
              <TouchableOpacity
                style={[
                  styles.viewToggleBtn,
                  viewMode === 'grid' && styles.viewToggleBtnActive,
                ]}
                onPress={() => setViewMode('grid')}
              >
                <LayoutGrid
                  size={15}
                  color={viewMode === 'grid' ? Colors.primary : Colors.textMuted}
                />
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.viewToggleBtn,
                  viewMode === 'list' && styles.viewToggleBtnActive,
                ]}
                onPress={() => setViewMode('list')}
              >
                <List
                  size={15}
                  color={viewMode === 'list' ? Colors.primary : Colors.textMuted}
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* Results List / Grid */}
          {isLoading ? (
            <SaraLoader message="Searching jewellery..." />
          ) : isError ? (
            <SaraLoader
              animated={false}
              message="Couldn't search right now. Please check your connection."
              onRetry={() => void refetch()}
            />
          ) : filteredProducts.length > 0 ? (
            <FlatList
              data={filteredProducts}
              key={viewMode}
              numColumns={viewMode === 'grid' ? 2 : 1}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => (
                <ProductCard product={item} viewMode={viewMode} />
              )}
            />
          ) : (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <SearchIcon size={36} color={Colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>No Jewellery Found</Text>
              <Text style={styles.emptySubtitle}>
                No pieces match &quot;{search}&quot;. Try exploring other keywords, purity, or popular suggestions below.
              </Text>
              <TouchableOpacity
                style={styles.exploreBtn}
                onPress={() => setSearch('')}
              >
                <Text style={styles.exploreBtnText}>Clear Search</Text>
              </TouchableOpacity>
            </View>
          )}
        </>
      ) : (
        /* Empty State: Trending Searches & Categories */
        <ScrollView
          style={styles.exploreScroll}
          contentContainerStyle={styles.exploreContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Popular Searches */}
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeaderLeft}>
              <TrendingUp size={18} color={Colors.primary} />
              <Text style={styles.sectionTitle}>Popular Searches</Text>
            </View>
          </View>

          <View style={styles.tagsContainer}>
            {POPULAR_SEARCHES.map((term) => (
              <TouchableOpacity
                key={term}
                style={styles.tagPill}
                onPress={() => handleSelectPopular(term)}
              >
                <SearchIcon size={12} color={Colors.textSecondary} />
                <Text style={styles.tagText}>{term}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Explore by Category */}
          <View style={[styles.sectionHeader, { marginTop: 24 }]}>
            <View style={styles.sectionHeaderLeft}>
              <Sparkles size={18} color={Colors.secondary} />
              <Text style={styles.sectionTitle}>Browse Categories</Text>
            </View>
          </View>

          <View style={styles.categoryGrid}>
            {categories
              .filter((c) => c.id !== 'all')
              .map((cat) => (
                <TouchableOpacity
                  key={cat.id}
                  style={styles.categoryCard}
                  onPress={() => handleSelectCategory(cat.id)}
                >
                  <Text style={styles.categoryCardText} numberOfLines={1}>
                    {cat.name}
                  </Text>
                  <ArrowRight size={14} color={Colors.secondary} />
                </TouchableOpacity>
              ))}
          </View>

          {/* Precious Metals Quick Links */}
          <View style={[styles.sectionHeader, { marginTop: 24 }]}>
            <View style={styles.sectionHeaderLeft}>
              <Sparkles size={18} color={Colors.secondary} />
              <Text style={styles.sectionTitle}>Shop by Metal</Text>
            </View>
          </View>

          <View style={styles.metalGrid}>
            {[
              { label: '22K Gold Jewellery', query: '22k' },
              { label: 'Diamond Collection', query: 'diamond' },
              { label: '925 Sterling Silver', query: 'silver' },
              { label: 'Platinum Pieces', query: 'platinum' },
            ].map((metal) => (
              <TouchableOpacity
                key={metal.label}
                style={styles.metalCard}
                onPress={() => handleSelectPopular(metal.query)}
              >
                <Text style={styles.metalCardText}>{metal.label}</Text>
                <ArrowRight size={14} color={Colors.secondary} />
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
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
    paddingVertical: 10,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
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
    gap: 8,
  },
  searchInput: {
    fontFamily: FontFamily.regular,
    flex: 1,
    fontSize: 14,
    color: Colors.text,
    height: '100%',
  },
  clearBtn: {
    padding: 4,
  },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  leftFilterBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  resultCount: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
    marginRight: 10,
  },
  purityChips: {
    gap: 6,
    alignItems: 'center',
  },
  purityChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  purityChipActive: {
    backgroundColor: Colors.secondaryMuted,
    borderColor: Colors.secondary,
  },
  purityChipText: {
    fontSize: 11,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  purityChipTextActive: {
    color: Colors.secondary,
    fontWeight: '700',
  },
  viewToggleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: 8,
    padding: 2,
    marginLeft: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  viewToggleBtn: {
    padding: 5,
    borderRadius: 6,
  },
  viewToggleBtnActive: {
    backgroundColor: Colors.surface,
  },
  listContent: {
    padding: 12,
    paddingBottom: 24,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: Colors.textSecondary,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingVertical: 64,
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700',
    color: Colors.primary,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  exploreBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  exploreBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '600',
  },
  exploreScroll: {
    flex: 1,
  },
  exploreContent: {
    padding: 16,
    paddingBottom: 40,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
    letterSpacing: -0.2,
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  tagText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  categoryCard: {
    width: '48%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  categoryCardText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
    flex: 1,
    marginRight: 6,
  },
  metalGrid: {
    gap: 10,
  },
  metalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  metalCardText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
  },
});

