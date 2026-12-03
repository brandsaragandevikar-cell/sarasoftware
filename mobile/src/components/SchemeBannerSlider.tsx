import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  View,
  Image,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  useWindowDimensions,
  Animated,
  ImageSourcePropType,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Colors } from '../theme/colors';

const AUTO_SLIDE_INTERVAL = 3000;

interface SchemeSlide {
  id: string;
  image: ImageSourcePropType;
  route: string;
  accessibilityLabel: string;
}

const SCHEME_SLIDES: SchemeSlide[] = [
  {
    id: 'suvarna-samruddhi',
    image: require('../../assets/images/scheme-banner-home/SARA-Suvarna-Samruddhi-Gold-Savings-Banner.png'),
    route: '/suvarna-samruddhi',
    accessibilityLabel: 'Suvarna Samruddhi Gold Savings Scheme',
  },
  {
    id: 'suvarna-vruddhi',
    image: require('../../assets/images/scheme-banner-home/SARA-Suvarna-Vruddhi-Jewelry-Elegance.png'),
    route: '/suvarna-vruddhi',
    accessibilityLabel: 'SARA Suvarna Vruddhi Jewelry Elegance Scheme',
  },
  {
    id: 'gold-rate-booking-scheme',
    image: require('../../assets/images/scheme-banner-home/SARA-Gold-Rate-Booking-at-Sara-Jewellers.png'),
    route: '/gold-rate-booking-scheme',
    accessibilityLabel: 'Gold Rate Booking at Sara Jewellers',
  },
];

export const SchemeBannerSlider: React.FC = () => {
  const { width: windowWidth } = useWindowDimensions();
  const slideWidth = Math.max(280, (windowWidth > 0 ? windowWidth : 360) - 32);
  const slideHeight = Math.round(slideWidth / (1967 / 799));

  const router = useRouter();
  const [activeIndex, setActiveIndex] = useState(0);
  const activeIndexRef = useRef(0);
  const flatListRef = useRef<FlatList<SchemeSlide>>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Animated dot values
  const [dotScales] = useState(() =>
    SCHEME_SLIDES.map((_, i) => new Animated.Value(i === 0 ? 1 : 0)),
  );

  const animateDots = useCallback(
    (nextIndex: number) => {
      SCHEME_SLIDES.forEach((_, i) => {
        Animated.spring(dotScales[i], {
          toValue: i === nextIndex ? 1 : 0,
          useNativeDriver: false,
          speed: 20,
          bounciness: 4,
        }).start();
      });
    },
    [dotScales],
  );

  const startTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      const next = (activeIndexRef.current + 1) % SCHEME_SLIDES.length;
      activeIndexRef.current = next;
      setActiveIndex(next);
      flatListRef.current?.scrollToIndex({ index: next, animated: true });
      animateDots(next);
    }, AUTO_SLIDE_INTERVAL);
  }, [animateDots]);

  useEffect(() => {
    startTimer();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [startTimer]);

  const handleMomentumScrollEnd = useCallback(
    (e: { nativeEvent: { contentOffset: { x: number } } }) => {
      const newIndex = Math.round(
        e.nativeEvent.contentOffset.x / slideWidth,
      );
      if (newIndex < 0 || newIndex >= SCHEME_SLIDES.length) return;
      activeIndexRef.current = newIndex;
      setActiveIndex(newIndex);
      animateDots(newIndex);
      startTimer(); // reset timer on manual swipe
    },
    [animateDots, startTimer, slideWidth],
  );

  const renderSlide = ({ item }: { item: SchemeSlide }) => (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={() => router.push(item.route as any)}
      accessibilityLabel={item.accessibilityLabel}
      accessibilityRole="button"
    >
      <Image
        source={item.image}
        style={[styles.bannerImage, { width: slideWidth, height: slideHeight }]}
        resizeMode="contain"
      />
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <FlatList
        ref={flatListRef}
        data={SCHEME_SLIDES}
        renderItem={renderSlide}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        snapToInterval={slideWidth}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleMomentumScrollEnd}
        getItemLayout={(_, index) => ({
          length: slideWidth,
          offset: slideWidth * index,
          index,
        })}
      />

      {/* Animated pill dot indicators */}
      <View style={styles.dotsRow}>
        {SCHEME_SLIDES.map((_, i) => {
          const dotWidth = dotScales[i].interpolate({
            inputRange: [0, 1],
            outputRange: [6, 22],
          });
          const dotOpacity = dotScales[i].interpolate({
            inputRange: [0, 1],
            outputRange: [0.4, 1],
          });
          return (
            <TouchableOpacity
              key={i}
              onPress={() => {
                activeIndexRef.current = i;
                flatListRef.current?.scrollToIndex({ index: i, animated: true });
                setActiveIndex(i);
                animateDots(i);
                startTimer();
              }}
              activeOpacity={0.7}
            >
              <Animated.View
                style={[
                  styles.dot,
                  {
                    width: dotWidth,
                    opacity: dotOpacity,
                    backgroundColor:
                      i === activeIndex ? Colors.primary : Colors.goldDark,
                  },
                ]}
              />
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 16,
    marginTop: 16,
    marginBottom: 4,
  },
  bannerImage: {
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#F0EBE3',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  dot: {
    height: 6,
    borderRadius: 3,
  },
});
