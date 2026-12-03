import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ImageSourcePropType,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Colors } from '../theme/colors';

export interface CategoryGridItem {
  id: string;
  label: string;
  image: ImageSourcePropType;
  categoryKeywords: string[];
  purityFilter?: string;
  isExplore?: boolean;
}

interface CategoryOption {
  id: string;
  slug?: string;
  name: string;
}

interface ShopByCategoryGridProps {
  categories?: CategoryOption[];
}

const CATEGORY_GRID_ITEMS: readonly CategoryGridItem[] = [
  {
    id: 'gold-necklace',
    label: 'Gold Necklace',
    image: require('../../assets/images/category-icon/Necklash.png'),
    categoryKeywords: [
      'necklaces',
      'necklace',
      'necklase',
      'necklace & earrings',
      'necklace earrings',
      'necklace sets',
      'necklace set',
    ],
    purityFilter: '22K',
  },
  {
    id: 'real-diamond-necklace',
    label: 'Real Diamond Necklace',
    image: require('../../assets/images/category-icon/RD-necklash.png'),
    categoryKeywords: [
      'necklaces',
      'necklace sets',
      'necklace set',
      'necklace & earrings',
      'necklace',
      'necklase',
    ],
    purityFilter: 'Diamond',
  },
  {
    id: 'bangles',
    label: 'Bangles',
    image: require('../../assets/images/category-icon/bangles.png'),
    categoryKeywords: ['bangles', 'bangle', 'chudi bangles', 'kadas', 'kada'],
  },
  {
    id: 'earrings',
    label: 'Earrings',
    image: require('../../assets/images/category-icon/earings.png'),
    categoryKeywords: ['earrings', 'earring', 'mini set earrings', 'mini set earring'],
  },
  {
    id: 'rings',
    label: 'Rings',
    image: require('../../assets/images/category-icon/rings.png'),
    categoryKeywords: ['rings', 'ring'],
  },
  {
    id: 'mangalsutras',
    label: 'Mangalsutras',
    image: require('../../assets/images/category-icon/mangalsutras.png'),
    categoryKeywords: [
      'mangalsutras',
      'mangalsutra',
      'manglasutra',
      'manglasutras',
      'mangalsutra pendants',
      'mangalsutra pendant',
    ],
  },
  {
    id: 'silver-necklace',
    label: 'Silver Necklace',
    image: require('../../assets/images/category-icon/silver-necklace.png'),
    categoryKeywords: [
      'silver necklace',
      'silver necklaces',
      'necklaces',
      'necklace',
      'necklase',
      'necklace & earrings',
      'necklace earrings',
      'necklace sets',
      'necklace set',
    ],
    purityFilter: 'Silver',
  },
  {
    id: 'explore',
    label: 'Explore',
    image: require('../../assets/images/category-icon/explore.png'),
    categoryKeywords: [],
    isExplore: true,
  },
];

/**
 * Resolves a category grid item against loaded backend/mock categories.
 */
function resolveCategoryTarget(
  item: CategoryGridItem,
  categories: CategoryOption[],
): string {
  if (item.isExplore) {
    return 'all';
  }

  for (const keyword of item.categoryKeywords) {
    const keywordLower = keyword.toLowerCase();
    const exactMatch = categories.find(
      (cat) =>
        cat.id.toLowerCase() === keywordLower ||
        cat.slug?.toLowerCase() === keywordLower ||
        cat.name.toLowerCase() === keywordLower,
    );
    if (exactMatch) {
      return exactMatch.id;
    }

    const partialMatch = categories.find((cat) =>
      cat.name.toLowerCase().includes(keywordLower),
    );
    if (partialMatch) {
      return partialMatch.id;
    }
  }

  return item.categoryKeywords[0] ?? 'all';
}

/**
 * 2x4 Category Icon Grid displayed after the New Arrivals section on the Home screen.
 */
export const ShopByCategoryGrid: React.FC<ShopByCategoryGridProps> = ({
  categories = [],
}) => {
  const router = useRouter();

  const handlePress = (item: CategoryGridItem) => {
    if (item.isExplore) {
      router.push('/(tabs)/catalogue?category=all&purity=all' as any);
      return;
    }

    const targetCategory = resolveCategoryTarget(item, categories);
    const purityParam = item.purityFilter
      ? `&purity=${encodeURIComponent(item.purityFilter)}`
      : '&purity=all';

    router.push(
      `/(tabs)/catalogue?category=${encodeURIComponent(targetCategory)}${purityParam}` as any,
    );
  };

  return (
    <View style={styles.sectionContainer}>
      <View style={styles.gridContainer}>
        {CATEGORY_GRID_ITEMS.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={styles.gridItem}
            onPress={() => handlePress(item)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={`Browse ${item.label}`}
          >
            <View style={styles.iconWrapper}>
              <Image
                source={item.image}
                style={styles.iconImage}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.itemLabel} numberOfLines={2}>
              {item.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  sectionContainer: {
    marginTop: 22,
    marginBottom: 6,
    paddingHorizontal: 12,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 16,
  },
  gridItem: {
    width: '25%',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  iconWrapper: {
    width: '100%',
    aspectRatio: 1,
    maxWidth: 78,
    maxHeight: 78,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  iconImage: {
    width: '100%',
    height: '100%',
  },
  itemLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.text,
    textAlign: 'center',
    lineHeight: 15,
    paddingHorizontal: 2,
  },
});

