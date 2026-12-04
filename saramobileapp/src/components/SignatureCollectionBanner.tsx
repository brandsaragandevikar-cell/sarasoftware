import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
} from 'react-native';
import { Colors, FontFamily } from '../theme/colors';
import { Sparkles, ArrowRight, ShieldCheck, MapPin } from 'lucide-react-native';
import { useRouter } from 'expo-router';

interface SignatureCollectionBannerProps {
  onPress?: () => void;
}

export const SignatureCollectionBanner: React.FC<SignatureCollectionBannerProps> = ({
  onPress,
}) => {
  const router = useRouter();

  const handlePress = () => {
    if (onPress) {
      onPress();
    } else {
      router.push('/(tabs)/catalogue');
    }
  };

  return (
    <View style={styles.wrapper}>
      {/* Editorial Luxury Card */}
      <View style={styles.card}>
        {/* Background Royal Jewelry Imagery */}
        <Image
          source={{
            uri: 'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=1200&q=80',
          }}
          style={styles.backgroundImage}
          resizeMode="cover"
        />

        {/* Purple tint overlay */}
        <View style={styles.gradientTop} />

        {/* Inner Gold Hairline Frame */}
        <View style={styles.innerFrame}>
          {/* Top Tagline / Badges */}
          <View style={styles.headerRow}>
            <View style={styles.badgePill}>
              <Sparkles size={11} color="#C8A84B" />
              <Text style={styles.badgePillText}>SIGNATURE COLLECTION</Text>
            </View>
            <View style={styles.heritageBadge}>
              <Text style={styles.heritageBadgeText}>HAUTE JOAILLERIE</Text>
            </View>
          </View>

          {/* Main Typography */}
          <View style={styles.contentBody}>
            <Text style={styles.heading}>Royal Heritage & Polki</Text>
            <Text style={styles.description}>
              Centuries of Vadodara jewellery legacy, crafted for the modern bride.
            </Text>

            {/* Feature Highlights Pills */}
            <View style={styles.pillsRow}>
              <View style={styles.featurePill}>
                <Text style={styles.featurePillText}>✦ Uncut Polki</Text>
              </View>
              <View style={styles.featurePill}>
                <Text style={styles.featurePillText}>✦ 22K Antique Karigari</Text>
              </View>
              <View style={styles.featurePill}>
                <Text style={styles.featurePillText}>✦ BIS 916 Pure</Text>
              </View>
            </View>
          </View>

          {/* Bottom Action Area */}
          <View style={styles.footerArea}>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handlePress}
              activeOpacity={0.88}
              accessibilityRole="button"
              accessibilityLabel="Browse Signature Collection"
            >
              <Text style={styles.primaryBtnText}>Browse Collection</Text>
              <View style={styles.btnArrowCircle}>
                <ArrowRight size={15} color="#FFFFFF" />
              </View>
            </TouchableOpacity>

            <View style={styles.suiteNotice}>
              <Sparkles size={11} color="#C8A84B" />
              <Text style={styles.suiteNoticeText}>
                Private Bridal Suite – Dandia Bazar {'&'} Waghodia Road, Vadodara
              </Text>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginHorizontal: 16,
    marginTop: 24,
    marginBottom: 8,
  },
  card: {
    position: 'relative',
    borderRadius: 20,
    overflow: 'hidden',
    // Vivid royal purple matching the design image
    backgroundColor: '#5E1F96',
    minHeight: 290,
    borderWidth: 1.5,
    borderColor: '#C8A84B',
    boxShadow: '0px 8px 24px rgba(94, 31, 150, 0.5)',
    elevation: 8,
  },
  backgroundImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    // Subtle jewellery imagery shows through purple
    opacity: 0.22,
  },
  gradientTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    // Purple overlay to keep background vivid and consistent
    backgroundColor: 'rgba(80, 20, 130, 0.45)',
  },
  innerFrame: {
    flex: 1,
    padding: 18,
    justifyContent: 'space-between',
    // Very subtle inner gold hairline — keeps it refined, not heavy
    borderWidth: 1,
    borderColor: 'rgba(200, 168, 75, 0.3)',
    borderRadius: 16,
    margin: 4,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  // "SIGNATURE COLLECTION" — transparent bg, gold rounded border + gold text
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: '#C8A84B',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 30,
  },
  badgePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#C8A84B',
    letterSpacing: 1.2,
  },
  // "HAUTE JOAILLERIE" — very dark purple fill, gold border + gold text
  heritageBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: '#2A0A4A',
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: '#C8A84B',
  },
  heritageBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#C8A84B',
    letterSpacing: 1.5,
  },
  contentBody: {
    marginBottom: 16,
  },
  heading: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -0.2,
    marginBottom: 8,
  },
  description: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: '#FFFFFF',
    lineHeight: 20,
    marginBottom: 14,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  // Feature pills — gold border, transparent bg, gold ✦ icon + text
  featurePill: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: '#C8A84B',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 30,
  },
  featurePillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#C8A84B',
  },
  footerArea: {
    gap: 12,
  },
  // "Browse Collection" — warm light gold button (left lighter, right darker circle)
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    // Light warm gold matching the design
    backgroundColor: '#E8C84A',
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 30,
    boxShadow: '0px 4px 12px rgba(200, 168, 75, 0.5)',
    elevation: 5,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '800',
    // Dark text for strong contrast on bright gold
    color: '#1A0A00',
    letterSpacing: 0.2,
  },
  // Arrow circle is darker amber — matches the design's circular arrow on the right
  btnArrowCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#B8861A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  suiteNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 2,
  },
  suiteNoticeText: {
    fontSize: 11.5,
    color: '#FFFFFF',
    fontWeight: '500',
  },
});
