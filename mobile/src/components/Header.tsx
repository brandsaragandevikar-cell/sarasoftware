import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Alert } from 'react-native';
import { Colors } from '../theme/colors';
import { Menu, Heart, ShoppingCart, Bell } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useFavouritesStore } from '../store/useFavouritesStore';
import { MenuDrawer } from './MenuDrawer';

interface HeaderProps {
  showActions?: boolean;
  onCartPress?: () => void;
  onNotificationPress?: () => void;
  cartCount?: number;
  notificationCount?: number;
}

export const Header: React.FC<HeaderProps> = ({
  showActions = true,
  onCartPress,
  onNotificationPress,
  cartCount = 0,
  notificationCount = 0,
}) => {
  const router = useRouter();
  const favourites = useFavouritesStore((s) => s.favourites);
  const [menuOpen, setMenuOpen] = useState(false);

  const handleCartPress = () => {
    if (onCartPress) {
      onCartPress();
    } else {
      Alert.alert(
        'Shopping Cart',
        'Your jewellery cart is empty. Start exploring our collections!',
      );
    }
  };

  const handleNotificationPress = () => {
    if (onNotificationPress) {
      onNotificationPress();
    } else {
      Alert.alert('Notifications', 'You have no new notifications at this time.');
    }
  };

  return (
    <>
      <View style={styles.container}>
        {/* Left: Menu Button */}
        <View style={styles.leftSection}>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => setMenuOpen(true)}
            accessibilityLabel="Open Navigation Menu"
            accessibilityRole="button"
          >
            <Menu size={20} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Center: Brand Logo */}
        <TouchableOpacity
          style={styles.brandContainer}
          onPress={() => router.push('/(tabs)')}
          activeOpacity={0.85}
          accessibilityLabel="SARA Gandevikar Jewellers Home"
          accessibilityRole="button"
        >
          <Image
            source={require('../../assets/images/sara-logo.png')}
            style={styles.logo}
            resizeMode="contain"
            accessibilityLabel="SARA Gandevikar Jewellers"
          />
        </TouchableOpacity>

        {/* Right: Action Buttons */}
        {showActions ? (
          <View style={styles.actions}>
            {/* Cart Icon */}
            <TouchableOpacity
              style={styles.iconButton}
              onPress={handleCartPress}
              accessibilityLabel="Shopping Cart"
            >
              <ShoppingCart size={19} color={Colors.textSecondary} />
              {cartCount > 0 && (
                <View style={[styles.badge, { backgroundColor: Colors.primary }]}>
                  <Text style={styles.badgeText}>{cartCount}</Text>
                </View>
              )}
            </TouchableOpacity>

            {/* Favourite Icon */}
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => router.push('/(tabs)/favourites')}
              accessibilityLabel="Favourites"
            >
              <Heart
                size={19}
                color={favourites.length > 0 ? Colors.error : Colors.textSecondary}
                fill={favourites.length > 0 ? Colors.error : 'transparent'}
              />
              {favourites.length > 0 && (
                <View style={[styles.badge, { backgroundColor: Colors.error }]}>
                  <Text style={styles.badgeText}>{favourites.length}</Text>
                </View>
              )}
            </TouchableOpacity>

            {/* Notification Icon */}
            <TouchableOpacity
              style={styles.iconButton}
              onPress={handleNotificationPress}
              accessibilityLabel="Notifications"
            >
              <Bell size={19} color={Colors.textSecondary} />
              {notificationCount > 0 && (
                <View style={[styles.badge, { backgroundColor: Colors.secondary }]}>
                  <Text style={styles.badgeText}>{notificationCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.leftSection} />
        )}
      </View>

      {/* Slide-In Left Menu Drawer */}
      <MenuDrawer visible={menuOpen} onClose={() => setMenuOpen(false)} />
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 40,
    paddingBottom: 6,
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 36,
  },
  logo: {
    width: 72,
    height: 50,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: Colors.primary,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '700',
  },
});
