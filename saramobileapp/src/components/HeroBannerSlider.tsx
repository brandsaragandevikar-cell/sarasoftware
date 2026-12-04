import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ImageBackground,
  ImageSourcePropType,
  FlatList,
  useWindowDimensions,
  Animated,
} from 'react-native';
import { Colors, FontFamily } from '../theme/colors';
import { Gem, ArrowRight } from 'lucide-react-native';

const AUTO_SLIDE_INTERVAL = 4500;

export interface HeroSlide {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  buttonLabel: string;
  imageSource: ImageSourcePropType;
}

const SLIDES: HeroSlide[] = [
  {
    id: '1',
    tag: 'BRIDAL COLLECTION 2026',
    title: 'Royal Polki &\nUncut Heritage',
    subtitle: 'Centuries of Vadodara legacy crafted\nfor the modern bride',
    buttonLabel: 'Explore Bridal',
    imageSource: require('../../assets/images/bridal-hero-bg.png'),
  },
  {
    id: '2',
    tag: 'FESTIVE HERITAGE 2026',
    title: 'Timeless Elegance,\nPure Craftsmanship',
    subtitle: 'Handcrafted in 22K Gold & Certified\nSolitaire Diamonds',
    buttonLabel: 'Explore Catalogue',
    imageSource: require('../../assets/images/festive-hero-bg.jpg'),
  },
  {
    id: '3',
    tag: 'DIAMOND SOLITAIRES',
    title: 'Pure Brilliance,\nEternal Beauty',
    subtitle: 'GIA-certified natural diamonds set\nin 18K & 22K gold',
    buttonLabel: 'View Diamonds',
    imageSource: require('../../assets/images/diamond-hero-bg.jpg'),
  },
];

interface HeroBannerSliderProps {
  onSlidePress?: (slide: HeroSlide) => void;
}

export const HeroBannerSlider: React.FC<HeroBannerSliderProps> = ({
  onSlidePress,
}) => {
  const { width: windowWidth } = useWindowDimensions();
  const slideWidth = Math.max(280, (windowWidth > 0 ? windowWidth : 360) - 32);

  const [activeIndex, setActiveIndex] = useState(0);
  const activeIndexRef = useRef(0);
  const flatListRef = useRef<FlatList<HeroSlide>>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [dotScales] = useState(() =>
    SLIDES.map((_, i) => new Animated.Value(i === 0 ? 1 : 0)),
  );

  const animateDots = useCallback(
    (nextIndex: number) => {
      SLIDES.forEach((_, i) => {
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
      const next = (activeIndexRef.current + 1) % SLIDES.length;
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
      activeIndexRef.current = newIndex;
      setActiveIndex(newIndex);
      animateDots(newIndex);
      startTimer();
    },
    [animateDots, startTimer, slideWidth],
  );

  const scrollToIndex = useCallback(
    (index: number) => {
      activeIndexRef.current = index;
      flatListRef.current?.scrollToIndex({ index, animated: true });
      setActiveIndex(index);
      animateDots(index);
      startTimer();
    },
    [animateDots, startTimer],
  );

  const renderSlide = ({ item }: { item: HeroSlide }) => (
    <ImageBackground
      source={item.imageSource}
      style={[styles.slide, { width: slideWidth }]}
      imageStyle={styles.slideImage}
      resizeMode="cover"
    >
      <View style={styles.heroOverlay}>
        <View style={styles.heroTag}>
          <Gem size={12} color="#F2C763" />
          <Text style={styles.heroTagText}>{item.tag}</Text>
        </View>

        <Text style={styles.heroTitle}>{item.title}</Text>
        <Text style={styles.heroSubtitle}>{item.subtitle}</Text>

        <TouchableOpacity
          style={styles.heroButton}
          onPress={() => onSlidePress?.(item)}
          activeOpacity={0.86}
          accessibilityRole="button"
          accessibilityLabel={item.buttonLabel}
        >
          <Text style={styles.heroButtonText}>{item.buttonLabel}</Text>
          <ArrowRight size={15} strokeWidth={2.4} color="#231008" />
        </TouchableOpacity>
      </View>
    </ImageBackground>
  );

  return (
    <View style={styles.container}>
      <FlatList
        ref={flatListRef}
        data={SLIDES}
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
        {SLIDES.map((_, i) => {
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
              onPress={() => scrollToIndex(i)}
              activeOpacity={0.7}
            >
              <Animated.View
                style={[
                  styles.dot,
                  {
                    width: dotWidth,
                    opacity: dotOpacity,
                    backgroundColor:
                      i === activeIndex ? Colors.primary : Colors.goldLight,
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
    marginTop: 12,
  },
  slide: {
    height: 224,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#2D0644',
    borderWidth: 1,
    borderColor: 'rgba(218, 175, 95, 0.25)',
    boxShadow: '0px 6px 18px rgba(45, 6, 68, 0.28)',
    elevation: 5,
  },
  slideImage: {
    borderRadius: 18,
  },
  heroOverlay: {
    flex: 1,
    paddingHorizontal: 18,
    paddingVertical: 18,
    justifyContent: 'center',
  },
  heroTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  heroTagText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#F2C763',
    letterSpacing: 1.5,
  },
  heroTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    lineHeight: 26,
    marginBottom: 8,
    maxWidth: '64%',
  },
  heroSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.90)',
    lineHeight: 20,
    marginBottom: 16,
    maxWidth: '62%',
  },
  heroButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#F2C763',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 24,
    gap: 8,
    boxShadow: '0px 3px 10px rgba(0, 0, 0, 0.22)',
    elevation: 3,
  },
  heroButtonText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#231008',
    letterSpacing: 0.2,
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
