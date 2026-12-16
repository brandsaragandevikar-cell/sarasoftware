import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  useWindowDimensions,
} from 'react-native';
import { ChevronUp, ChevronDown, Sparkles } from 'lucide-react-native';
import { LiveMetalRate } from '../types';
import { rateUnitLabel } from '../services/productsApi';
import { purityLabel } from '../utils/purityLabel';

const AUTO_SLIDE_INTERVAL = 3500;

interface RatesBannerProps {
  rates: LiveMetalRate[];
}

export const RatesBanner: React.FC<RatesBannerProps> = ({ rates }) => {
  const visibleRates = useMemo(
    () => rates.filter((rate) => rate.ratePerGram > 0),
    [rates],
  );

  // Group rates into pairs of 2 items per slide page
  const ratePairs = useMemo(() => {
    const pairs: LiveMetalRate[][] = [];
    for (let i = 0; i < visibleRates.length; i += 2) {
      pairs.push(visibleRates.slice(i, i + 2));
    }
    return pairs;
  }, [visibleRates]);

  const { width: windowWidth } = useWindowDimensions();
  const outerMargin = 32; // 16px left + 16px right
  const innerHorizontalPadding = 24; // 12px left + 12px right inside banner card
  const dividerSpace = 17; // 8px gap + 1px divider + 8px gap
  const pageWidth = Math.max(280, (windowWidth > 0 ? windowWidth : 360) - outerMargin);
  const cardWidth = Math.max(
    115,
    Math.floor((pageWidth - innerHorizontalPadding - dividerSpace) / 2),
  );

  const flatListRef = useRef<FlatList<LiveMetalRate[]>>(null);
  const activeIndexRef = useRef(0);
  const [, setActiveIndex] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (ratePairs.length <= 1) return;

    timerRef.current = setInterval(() => {
      const nextIndex = (activeIndexRef.current + 1) % ratePairs.length;
      activeIndexRef.current = nextIndex;
      setActiveIndex(nextIndex);
      flatListRef.current?.scrollToIndex({ index: nextIndex, animated: true });
    }, AUTO_SLIDE_INTERVAL);
  }, [ratePairs.length]);

  useEffect(() => {
    startTimer();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [startTimer]);

  const handleMomentumScrollEnd = useCallback(
    (e: { nativeEvent: { contentOffset: { x: number } } }) => {
      if (pageWidth <= 0) return;
      const newIndex = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
      activeIndexRef.current = newIndex;
      setActiveIndex(newIndex);
      startTimer();
    },
    [pageWidth, startTimer],
  );

  const handleScrollBeginDrag = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
  }, []);

  if (visibleRates.length === 0) return null;

  return (
    <View style={styles.outerWrapper}>
      <View style={styles.container}>
        {/* Header Row */}
        <View style={styles.titleRow}>
          <View style={styles.titleLeft}>
            <View style={styles.goldIconBadge}>
              <Sparkles size={11} color="#3B1205" />
            </View>
            <Text style={styles.sectionTitle}>
              TODAY&apos;S LIVE BULLION RATES
            </Text>
          </View>

          <View style={styles.livePill}>
            <Text style={styles.badgeLiveText}>LIVE</Text>
            <View style={styles.liveDot} />
          </View>
        </View>

        {/* Sliding Pairs */}
        <FlatList
          ref={flatListRef}
          data={ratePairs}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(_, index) => `rate-pair-${index}`}
          snapToInterval={pageWidth}
          decelerationRate="fast"
          onMomentumScrollEnd={handleMomentumScrollEnd}
          onScrollBeginDrag={handleScrollBeginDrag}
          onScrollToIndexFailed={(info) => {
            setTimeout(() => {
              flatListRef.current?.scrollToIndex({
                index: info.index,
                animated: true,
              });
            }, 100);
          }}
          getItemLayout={(_, index) => ({
            length: pageWidth,
            offset: pageWidth * index,
            index,
          })}
          renderItem={({ item: pair }) => (
            <View style={[styles.slidePage, { width: pageWidth }]}>
              {pair.map((rate, idx) => {
                const isUp = rate.change >= 0;
                return (
                  <React.Fragment key={rate.id}>
                    {idx === 1 && <View style={styles.verticalDivider} />}
                    <View style={[styles.rateCard, { width: cardWidth }]}>
                      <View style={styles.rateHeader}>
                        <Text style={styles.metalName} numberOfLines={1}>
                          {rate.metal}
                        </Text>
                        <Text style={styles.purityBadge} numberOfLines={1}>
                          {purityLabel(rate.purity, rate.metal)}
                        </Text>
                      </View>

                      <View style={styles.rateBody}>
                        <Text style={styles.rateValue} numberOfLines={1}>
                          ₹{rate.displayRate.toLocaleString('en-IN')}
                          <Text style={styles.rateUnit}> {rateUnitLabel(rate.displayUnit)}</Text>
                        </Text>

                        <View style={styles.trendRow}>
                          {isUp ? (
                            <ChevronUp
                              size={13}
                              strokeWidth={2.6}
                              color="#22C55E"
                            />
                          ) : (
                            <ChevronDown
                              size={13}
                              strokeWidth={2.6}
                              color="#EF4444"
                            />
                          )}
                          <Text
                            style={[
                              styles.trendText,
                              { color: isUp ? '#22C55E' : '#EF4444' },
                            ]}
                          >
                            {isUp ? `+${rate.change.toLocaleString('en-IN')}` : `-${Math.abs(rate.change).toLocaleString('en-IN')}`}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </React.Fragment>
                );
              })}
            </View>
          )}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  outerWrapper: {
    marginHorizontal: 16,
    marginTop: 8,
  },
  container: {
    paddingTop: 11,
    paddingBottom: 13,
    backgroundColor: '#2E0746',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(218, 175, 95, 0.28)',
    overflow: 'hidden',
    boxShadow: '0px 4px 14px rgba(46, 7, 70, 0.25)',
    elevation: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    marginBottom: 10,
  },
  titleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  goldIconBadge: {
    width: 22,
    height: 17,
    borderRadius: 6,
    backgroundColor: '#F3C766',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#F0C460',
    letterSpacing: 0.9,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DC2626',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 12,
  },
  badgeLiveText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.8,
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#FFFFFF',
  },
  slidePage: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  verticalDivider: {
    width: 1,
    height: 36,
    backgroundColor: 'rgba(218, 175, 95, 0.35)',
    marginHorizontal: 8,
  },
  rateCard: {
    backgroundColor: '#390B54',
    borderRadius: 11,
    paddingVertical: 9,
    paddingHorizontal: 11,
    borderWidth: 1,
    borderColor: 'rgba(212, 175, 110, 0.38)',
  },
  rateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  metalName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
    flex: 1,
    marginRight: 4,
  },
  purityBadge: {
    fontSize: 8.5,
    fontWeight: '600',
    color: '#F3C766',
    backgroundColor: 'rgba(243, 199, 102, 0.14)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  rateBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  rateValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  rateUnit: {
    fontSize: 11,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.78)',
  },
  trendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  trendText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
});
