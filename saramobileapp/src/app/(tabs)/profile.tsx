import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Linking,
  Alert,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  User,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Award,
  Heart,
  Sparkles,
  Coins,
  Gift,
  ShieldCheck,
  ChevronRight,
  Edit3,
  Check,
  X,
  LogOut,
  LogIn,
  MessageCircle,
  Lock,
  RotateCcw,
  CreditCard,
  Building2,
  BookOpen,
} from 'lucide-react-native';
import { Colors, FontFamily } from '../../theme/colors';
import { Header } from '../../components/Header';
import { useAuthStore, UserProfile } from '../../store/useAuthStore';
import { formatIndianPhone, INDIAN_MOBILE_ERROR, isValidIndianMobile, normalizeIndianPhone } from '../../utils/phone';
import { useFavouritesStore } from '../../store/useFavouritesStore';
import { DateSelectModal } from '../../components/DateSelectModal';
import { schemesApi, type SchemeSummary } from '../../services/schemesApi';
import { pickFeaturedScheme } from '../../utils/passbook';
import {
  formatDisplayDate,
  validateCustomerForm,
  type MaritalStatusOption,
} from '../../utils/customerValidation';

export default function YouProfileScreen() {
  const router = useRouter();
  const { user, isAuthenticated, updateProfile, logout, lockApp, resetAccount } = useAuthStore();
  const favourites = useFavouritesStore((s) => s.favourites);

  // Suvarna Samruddhi enrolment: show the Passbook card instead of Gold SIP when enrolled
  const [featuredScheme, setFeaturedScheme] = useState<SchemeSummary | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!isAuthenticated) {
        setFeaturedScheme(null);
        return;
      }
      let cancelled = false;
      schemesApi
        .getMySchemes()
        .then((list) => {
          if (!cancelled) setFeaturedScheme(pickFeaturedScheme(list));
        })
        .catch(() => {
          if (!cancelled) setFeaturedScheme(null);
        });
      return () => {
        cancelled = true;
      };
    }, [isAuthenticated]),
  );

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [activeDatePicker, setActiveDatePicker] = useState<'dob' | 'anniversary' | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [formData, setFormData] = useState<UserProfile>({
    id: user?.id ?? '',
    fullName: user?.fullName ?? '',
    phone: user?.phone ?? '',
    email: user?.email ?? '',
    role: user?.role ?? 'CUSTOMER',
    city: user?.city ?? '',
    address: user?.address ?? '',
    pincode: user?.pincode ?? '',
    membershipTier: user?.membershipTier ?? 'SARA Privilege Member',
    memberSince: user?.memberSince ?? new Date().getFullYear().toString(),
    dob: user?.dob ?? '',
    maritalStatus: user?.maritalStatus ?? '',
    anniversary: user?.anniversary ?? '',
    panNumber: user?.panNumber ?? '',
    hasGst: Boolean(user?.hasGst),
    gstNumber: user?.gstNumber ?? '',
  });

  const openEditModal = () => {
    if (user) {
      setFormData({
        ...user,
        phone: formatIndianPhone(user.phone),
        dob: user.dob || '',
        maritalStatus: user.maritalStatus || '',
        anniversary: user.anniversary || '',
        panNumber: user.panNumber || '',
        hasGst: Boolean(user.hasGst || user.gstNumber),
        gstNumber: user.gstNumber || '',
      });
    }
    setIsEditModalOpen(true);
  };

  const handleSaveProfile = async () => {
    if (!formData.fullName.trim() || !formData.phone.trim()) {
      Alert.alert('Required Fields', 'Please enter your Full Name and Mobile Number.');
      return;
    }
    if (!isValidIndianMobile(formData.phone)) {
      Alert.alert('Invalid Mobile Number', INDIAN_MOBILE_ERROR);
      return;
    }

    const validationErrors = validateCustomerForm({
      fullName: formData.fullName,
      address: formData.address || '',
      email: formData.email || '',
      dateOfBirth: formData.dob || '',
      maritalStatus: formData.maritalStatus || '',
      anniversaryDate: formData.anniversary || '',
      panNumber: formData.panNumber || '',
      hasGst: Boolean(formData.hasGst),
      gstNumber: formData.gstNumber || '',
    });

    if (Object.keys(validationErrors).length > 0) {
      Alert.alert('Invalid Details', Object.values(validationErrors)[0]);
      return;
    }

    setSavingProfile(true);
    const res = await updateProfile({
      ...formData,
      phone: normalizeIndianPhone(formData.phone),
      anniversary: formData.maritalStatus === 'MARRIED' ? formData.anniversary || '' : '',
      panNumber: (formData.panNumber || '').trim().toUpperCase(),
      hasGst: Boolean(formData.hasGst),
      gstNumber: formData.hasGst ? (formData.gstNumber || '').trim().toUpperCase() : '',
    });
    setSavingProfile(false);

    if (!res.success) {
      Alert.alert('Update Failed', res.error || 'Could not update profile details.');
      return;
    }
    setIsEditModalOpen(false);
  };

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out of your SARA account?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: () => {
          logout();
        },
      },
    ]);
  };

  const handleLockApp = () => {
    lockApp();
  };

  const handleResetDemo = () => {
    Alert.alert(
      'Reset First-Time Onboarding',
      'This will clear the saved PIN and registration so you can test the first-time Mobile Number + OTP + PIN creation again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset & Test',
          style: 'destructive',
          onPress: () => {
            resetAccount();
          },
        },
      ]
    );
  };

  const handleQuickSignIn = () => {
    router.push('/(auth)/login-phone');
  };

  const initials = (user?.fullName || 'Sara User')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  return (
    <View style={styles.screen}>
      <Header />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Top Royal Purple User Profile Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.memberBadge}>
              <Award size={12} color="#F2C763" />
              <Text style={styles.memberBadgeText}>
                {isAuthenticated && user?.membershipTier
                  ? user.membershipTier.toUpperCase()
                  : 'SARA GUEST MEMBER'}
              </Text>
            </View>

            {isAuthenticated && user && (
              <TouchableOpacity
                style={styles.editBtn}
                onPress={openEditModal}
                accessibilityRole="button"
                accessibilityLabel="Edit User Details"
              >
                <Edit3 size={13} color="#231008" />
                <Text style={styles.editBtnText}>Edit Details</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.profileRow}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarInitials}>
                {isAuthenticated && user ? initials : 'SG'}
              </Text>
            </View>

            <View style={styles.profileMainInfo}>
              <Text style={styles.userName}>
                {isAuthenticated && user ? user.fullName : 'Welcome to SARA'}
              </Text>
              <Text style={styles.userSub}>
                {isAuthenticated && user
                  ? `${formatIndianPhone(user.phone)}${user.city ? ` • ${user.city}` : ''}`
                  : 'Sign in to view & manage your personal jewellery profile'}
              </Text>
              {isAuthenticated && user && (
                <Text style={styles.customerIdText}>
                  Customer ID: {user.id} • Member since {user.memberSince}
                </Text>
              )}
            </View>
          </View>

          {!isAuthenticated && (
            <TouchableOpacity
              style={styles.signInHeroBtn}
              onPress={handleQuickSignIn}
              accessibilityRole="button"
              accessibilityLabel="Sign In to Account"
            >
              <LogIn size={16} color="#231008" />
              <Text style={styles.signInHeroBtnText}>Sign In to Your Account</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Personal Details Card */}
        {isAuthenticated && user && (
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionTitleGroup}>
                <User size={16} color={Colors.primary} />
                <Text style={styles.sectionTitle}>PERSONAL DETAILS</Text>
              </View>
              <TouchableOpacity onPress={openEditModal}>
                <Text style={styles.actionLinkText}>Update</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.detailRow}>
              <View style={styles.detailIconBox}>
                <User size={16} color={Colors.primary} />
              </View>
              <View style={styles.detailContent}>
                <Text style={styles.detailLabel}>Full Name</Text>
                <Text style={styles.detailValue}>{user.fullName}</Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.detailRow}>
              <View style={styles.detailIconBox}>
                <Phone size={16} color={Colors.primary} />
              </View>
              <View style={styles.detailContent}>
                <Text style={styles.detailLabel}>Mobile Number</Text>
                <Text style={styles.detailValue}>{formatIndianPhone(user.phone)}</Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.detailRow}>
              <View style={styles.detailIconBox}>
                <Mail size={16} color={Colors.primary} />
              </View>
              <View style={styles.detailContent}>
                <Text style={styles.detailLabel}>Email Address</Text>
                <Text style={styles.detailValue}>{user.email || 'Not Set'}</Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.detailRow}>
              <View style={styles.detailIconBox}>
                <MapPin size={16} color={Colors.primary} />
              </View>
              <View style={styles.detailContent}>
                <Text style={styles.detailLabel}>Delivery / Showroom Address</Text>
                <Text style={styles.detailValue}>
                  {[user.address, user.city, user.pincode].filter(Boolean).join(', ') || 'Not Set'}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.datesRow}>
              <View style={styles.dateBox}>
                <Calendar size={14} color={Colors.goldDark} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailLabel}>Date of Birth</Text>
                  <Text style={styles.detailValue}>
                    {user.dob ? formatDisplayDate(user.dob) : 'Not Set'}
                  </Text>
                </View>
              </View>

              <View style={styles.dateBox}>
                <Heart size={14} color={Colors.goldDark} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailLabel}>Marital Status</Text>
                  <Text style={styles.detailValue}>
                    {user.maritalStatus === 'MARRIED'
                      ? 'Married'
                      : user.maritalStatus === 'UNMARRIED'
                        ? 'Unmarried'
                        : 'Not Set'}
                  </Text>
                </View>
              </View>
            </View>

            {(user.maritalStatus === 'MARRIED' || Boolean(user.anniversary)) && (
              <>
                <View style={styles.divider} />
                <View style={styles.detailRow}>
                  <View style={styles.detailIconBox}>
                    <Sparkles size={16} color={Colors.primary} />
                  </View>
                  <View style={styles.detailContent}>
                    <Text style={styles.detailLabel}>Anniversary Date</Text>
                    <Text style={styles.detailValue}>
                      {user.anniversary ? formatDisplayDate(user.anniversary) : 'Not Set'}
                    </Text>
                  </View>
                </View>
              </>
            )}

            <View style={styles.divider} />

            <View style={styles.datesRow}>
              <View style={styles.dateBox}>
                <CreditCard size={14} color={Colors.goldDark} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailLabel}>PAN Card Number</Text>
                  <Text style={styles.detailValue}>{user.panNumber || 'Not Added'}</Text>
                </View>
              </View>

              <View style={styles.dateBox}>
                <Building2 size={14} color={Colors.goldDark} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailLabel}>GST Number (Return Benefit)</Text>
                  <Text style={styles.detailValue}>
                    {user.hasGst && user.gstNumber ? user.gstNumber : 'Not Registered'}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {/* Quick Stats & Saved Activity */}
        <View style={styles.statsGrid}>
          <TouchableOpacity
            style={styles.statCard}
            onPress={() => router.push('/(tabs)/favourites')}
            activeOpacity={0.82}
          >
            <View
              style={[
                styles.statIconWrap,
                { backgroundColor: 'rgba(220, 38, 38, 0.10)' },
              ]}
            >
              <Heart size={18} color={Colors.error} />
            </View>
            <Text style={styles.statNumber}>{favourites.length}</Text>
            <Text style={styles.statLabel}>Saved Wishlist</Text>
          </TouchableOpacity>

          {featuredScheme ? (
            <TouchableOpacity
              style={styles.statCard}
              onPress={() =>
                router.push({ pathname: '/passbook', params: { schemeId: featuredScheme.id } } as any)
              }
              activeOpacity={0.82}
              accessibilityLabel={`Passbook, ${featuredScheme.totalInstallmentsPaid} of 10 installments paid`}
            >
              <View
                style={[
                  styles.statIconWrap,
                  { backgroundColor: Colors.secondaryMuted },
                ]}
              >
                <BookOpen size={18} color={Colors.goldDark} />
              </View>
              <Text style={styles.statNumber}>Passbook</Text>
              <Text style={styles.statLabel}>{featuredScheme.totalInstallmentsPaid}/10 paid</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.statCard}
              onPress={() => router.push('/gold-sip' as any)}
              activeOpacity={0.82}
            >
              <View
                style={[
                  styles.statIconWrap,
                  { backgroundColor: Colors.secondaryMuted },
                ]}
              >
                <Coins size={18} color={Colors.goldDark} />
              </View>
              <Text style={styles.statNumber}>Gold SIP</Text>
              <Text style={styles.statLabel}>Monthly Savings</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.statCard}
            onPress={() => router.push('/gift-voucher' as any)}
            activeOpacity={0.82}
          >
            <View
              style={[
                styles.statIconWrap,
                { backgroundColor: Colors.primaryMuted },
              ]}
            >
              <Gift size={18} color={Colors.primary} />
            </View>
            <Text style={styles.statNumber}>Vouchers</Text>
            <Text style={styles.statLabel}>Gift Cards</Text>
          </TouchableOpacity>
        </View>

        {/* My Jewellery Plans & Services */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleGroup}>
              <Sparkles size={16} color={Colors.goldDark} />
              <Text style={styles.sectionTitle}>MY SCHEMES & SERVICES</Text>
            </View>
          </View>

          {[
            {
              title: 'Digi Gold & Silver Vault',
              subtitle: 'Buy & track 24K 999 pure digital gold',
              route: '/digi-gold',
            },
            {
              title: 'Suvarna Samruddhi & SIP Plans',
              subtitle: '11+1 monthly gold jewellery saving scheme',
              route: '/gold-sip',
            },
            {
              title: 'My Jewellery Purchases',
              subtitle: 'View bills & receipts across all showroom branches',
              route: '/my-purchases',
            },
            {
              title: 'Gold Rate Booking',
              subtitle: 'Lock today’s gold rate for upcoming weddings',
              route: '/gold-rate-booking',
            },
            {
              title: 'My Wishlist & Shortlisted Designs',
              subtitle: `${favourites.length} jewellery designs saved`,
              route: '/(tabs)/favourites',
            },
          ].map((item, idx, arr) => (
            <React.Fragment key={item.route}>
              <TouchableOpacity
                style={styles.menuRow}
                onPress={() => router.push(item.route as any)}
              >
                <View style={styles.menuRowTextWrap}>
                  <Text style={styles.menuRowTitle}>{item.title}</Text>
                  <Text style={styles.menuRowSubtitle}>{item.subtitle}</Text>
                </View>
                <ChevronRight size={16} color={Colors.textMuted} />
              </TouchableOpacity>
              {idx < arr.length - 1 && <View style={styles.divider} />}
            </React.Fragment>
          ))}
        </View>

        {/* Concierge & Account Actions */}
        <View style={styles.sectionCard}>
          <TouchableOpacity
            style={styles.menuRow}
            onPress={() =>
              Linking.openURL(
                'https://wa.me/919913387779?text=Hello%20Sara%20Gandevikar%20Jewellers%2C%20I%20would%20like%20to%20book%20a%20private%20showroom%20visit.',
              )
            }
          >
            <View style={styles.rowWithIcon}>
              <MessageCircle size={18} color="#15803D" />
              <View style={styles.menuRowTextWrap}>
                <Text style={styles.menuRowTitle}>
                  Book Private Bridal Appointment
                </Text>
                <Text style={styles.menuRowSubtitle}>
                  Dandia Bazar & Waghodia Road Showrooms, Vadodara
                </Text>
              </View>
            </View>
            <ChevronRight size={16} color={Colors.textMuted} />
          </TouchableOpacity>

          {isAuthenticated && (
            <>
              <View style={styles.divider} />
              <TouchableOpacity
                style={styles.menuRow}
                onPress={handleLockApp}
              >
                <View style={styles.rowWithIcon}>
                  <Lock size={18} color={Colors.gold} />
                  <View style={styles.menuRowTextWrap}>
                    <Text style={[styles.menuRowTitle, { color: Colors.goldDark }]}>
                      Lock App (4-Digit PIN / Biometric)
                    </Text>
                    <Text style={styles.menuRowSubtitle}>
                      Require 4-digit PIN or fingerprint to unlock
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={Colors.gold} />
              </TouchableOpacity>

              <View style={styles.divider} />
              <TouchableOpacity
                style={styles.menuRow}
                onPress={handleResetDemo}
              >
                <View style={styles.rowWithIcon}>
                  <RotateCcw size={18} color={Colors.primary} />
                  <View style={styles.menuRowTextWrap}>
                    <Text style={[styles.menuRowTitle, { color: Colors.primary }]}>
                      Reset First-Time Registration (Demo)
                    </Text>
                    <Text style={styles.menuRowSubtitle}>
                      Test Mobile Number ➔ OTP ➔ 4-digit PIN setup again
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={Colors.primary} />
              </TouchableOpacity>

              <View style={styles.divider} />
              <TouchableOpacity
                style={styles.menuRow}
                onPress={handleSignOut}
              >
                <View style={styles.rowWithIcon}>
                  <LogOut size={18} color={Colors.error} />
                  <View style={styles.menuRowTextWrap}>
                    <Text style={[styles.menuRowTitle, { color: Colors.error }]}>
                      Sign Out
                    </Text>
                    <Text style={styles.menuRowSubtitle}>
                      Safely log out from this device
                    </Text>
                  </View>
                </View>
                <ChevronRight size={16} color={Colors.error} />
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* Trust Footer */}
        <View style={styles.trustBanner}>
          <ShieldCheck size={16} color={Colors.goldDark} />
          <Text style={styles.trustBannerText}>
            100% BIS 916 Hallmarked Gold & Certified Diamonds
          </Text>
        </View>
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal
        visible={isEditModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setIsEditModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Personal Details</Text>
              <TouchableOpacity
                onPress={() => setIsEditModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <X size={18} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Full Name</Text>
              <TextInput
                style={styles.input}
                value={formData.fullName}
                onChangeText={(text) =>
                  setFormData((prev) => ({ ...prev, fullName: text }))
                }
                placeholder="Enter full name"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.inputLabel}>Mobile Number</Text>
              <TextInput
                style={styles.input}
                value={formData.phone}
                onChangeText={(text) =>
                  setFormData((prev) => ({ ...prev, phone: text }))
                }
                keyboardType="phone-pad"
                placeholder="Enter mobile number"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.inputLabel}>Email Address</Text>
              <TextInput
                style={styles.input}
                value={formData.email}
                onChangeText={(text) =>
                  setFormData((prev) => ({ ...prev, email: text }))
                }
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="Enter email address"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.inputLabel}>Residential Address</Text>
              <TextInput
                style={styles.input}
                value={formData.address}
                onChangeText={(text) =>
                  setFormData((prev) => ({ ...prev, address: text }))
                }
                placeholder="Enter street/society address"
                placeholderTextColor={Colors.textMuted}
              />

              <View style={styles.twoColInputs}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>City</Text>
                  <TextInput
                    style={styles.input}
                    value={formData.city}
                    onChangeText={(text) =>
                      setFormData((prev) => ({ ...prev, city: text }))
                    }
                    placeholder="City"
                    placeholderTextColor={Colors.textMuted}
                  />
                </View>

                <View style={{ width: 110 }}>
                  <Text style={styles.inputLabel}>Pincode</Text>
                  <TextInput
                    style={styles.input}
                    value={formData.pincode}
                    onChangeText={(text) =>
                      setFormData((prev) => ({ ...prev, pincode: text }))
                    }
                    keyboardType="number-pad"
                    placeholder="390007"
                    placeholderTextColor={Colors.textMuted}
                  />
                </View>
              </View>

              <Text style={styles.inputLabel}>Date of Birth</Text>
              <TouchableOpacity
                style={styles.datePickerInput}
                onPress={() => setActiveDatePicker('dob')}
              >
                <Text
                  style={[
                    styles.datePickerInputText,
                    !formData.dob && { color: Colors.textMuted },
                  ]}
                >
                  {formData.dob ? formatDisplayDate(formData.dob) : 'Select Date of Birth'}
                </Text>
                <Calendar size={16} color={Colors.primary} />
              </TouchableOpacity>

              <Text style={styles.inputLabel}>Marital Status</Text>
              <View style={styles.segmentRow}>
                {(['UNMARRIED', 'MARRIED'] as MaritalStatusOption[]).map((statusOption) => {
                  const active = formData.maritalStatus === statusOption;
                  return (
                    <TouchableOpacity
                      key={statusOption}
                      style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                      onPress={() =>
                        setFormData((prev) => ({
                          ...prev,
                          maritalStatus: statusOption,
                          anniversary: statusOption === 'UNMARRIED' ? '' : prev.anniversary,
                        }))
                      }
                    >
                      <Text
                        style={[
                          styles.segmentBtnText,
                          active && styles.segmentBtnTextActive,
                        ]}
                      >
                        {statusOption === 'MARRIED' ? 'Married' : 'Unmarried'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {formData.maritalStatus === 'MARRIED' && (
                <>
                  <Text style={styles.inputLabel}>Anniversary Date</Text>
                  <TouchableOpacity
                    style={styles.datePickerInput}
                    onPress={() => setActiveDatePicker('anniversary')}
                  >
                    <Text
                      style={[
                        styles.datePickerInputText,
                        !formData.anniversary && { color: Colors.textMuted },
                      ]}
                    >
                      {formData.anniversary
                        ? formatDisplayDate(formData.anniversary)
                        : 'Select Anniversary Date'}
                    </Text>
                    <Sparkles size={16} color={Colors.primary} />
                  </TouchableOpacity>
                </>
              )}

              <Text style={styles.inputLabel}>PAN Card Number</Text>
              <TextInput
                style={styles.input}
                value={formData.panNumber || ''}
                onChangeText={(text) =>
                  setFormData((prev) => ({
                    ...prev,
                    panNumber: text.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                  }))
                }
                autoCapitalize="characters"
                maxLength={10}
                placeholder="e.g. ABCDE1234F"
                placeholderTextColor={Colors.textMuted}
              />

              <Text style={styles.inputLabel}>GST Number (For GST Return / Benefit)</Text>
              <View style={styles.segmentRow}>
                <TouchableOpacity
                  style={[styles.segmentBtn, !formData.hasGst && styles.segmentBtnActive]}
                  onPress={() =>
                    setFormData((prev) => ({ ...prev, hasGst: false, gstNumber: '' }))
                  }
                >
                  <Text
                    style={[
                      styles.segmentBtnText,
                      !formData.hasGst && styles.segmentBtnTextActive,
                    ]}
                  >
                    No GST
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.segmentBtn, formData.hasGst && styles.segmentBtnActive]}
                  onPress={() => setFormData((prev) => ({ ...prev, hasGst: true }))}
                >
                  <Text
                    style={[
                      styles.segmentBtnText,
                      formData.hasGst && styles.segmentBtnTextActive,
                    ]}
                  >
                    Yes, Add GST
                  </Text>
                </TouchableOpacity>
              </View>

              {formData.hasGst && (
                <>
                  <Text style={styles.inputLabel}>GSTIN *</Text>
                  <TextInput
                    style={styles.input}
                    value={formData.gstNumber || ''}
                    onChangeText={(text) =>
                      setFormData((prev) => ({
                        ...prev,
                        gstNumber: text.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                      }))
                    }
                    autoCapitalize="characters"
                    maxLength={15}
                    placeholder="e.g. 24ABCDE1234F1Z5"
                    placeholderTextColor={Colors.textMuted}
                  />
                </>
              )}

              <TouchableOpacity
                style={[styles.saveBtn, savingProfile && { opacity: 0.7 }]}
                onPress={handleSaveProfile}
                disabled={savingProfile}
                accessibilityRole="button"
                accessibilityLabel="Save Personal Details"
              >
                <Check size={16} color="#FFFFFF" />
                <Text style={styles.saveBtnText}>
                  {savingProfile ? 'Saving...' : 'Save Details'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <DateSelectModal
        visible={activeDatePicker === 'dob'}
        title="Select Date of Birth"
        value={formData.dob}
        defaultYear={1995}
        variant="light"
        onConfirm={(iso) => setFormData((prev) => ({ ...prev, dob: iso }))}
        onClear={() => setFormData((prev) => ({ ...prev, dob: '' }))}
        onClose={() => setActiveDatePicker(null)}
      />

      <DateSelectModal
        visible={activeDatePicker === 'anniversary'}
        title="Select Anniversary Date"
        value={formData.anniversary}
        defaultYear={2020}
        variant="light"
        onConfirm={(iso) => setFormData((prev) => ({ ...prev, anniversary: iso }))}
        onClear={() => setFormData((prev) => ({ ...prev, anniversary: '' }))}
        onClose={() => setActiveDatePicker(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
  },
  heroCard: {
    backgroundColor: '#2E0746',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(218, 175, 95, 0.35)',
    marginBottom: 16,
    boxShadow: '0px 6px 18px rgba(46, 7, 70, 0.25)',
    elevation: 5,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  memberBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(242, 199, 99, 0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(242, 199, 99, 0.35)',
  },
  memberBadgeText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#F2C763',
    letterSpacing: 0.9,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F2C763',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
  },
  editBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#231008',
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#3D0C5E',
    borderWidth: 2,
    borderColor: '#F2C763',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700',
    color: '#F2C763',
    letterSpacing: 1,
  },
  profileMainInfo: {
    flex: 1,
  },
  userName: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  userSub: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.85)',
    marginTop: 3,
  },
  customerIdText: {
    fontSize: 10.5,
    color: '#F2C763',
    marginTop: 5,
    fontWeight: '600',
  },
  signInHeroBtn: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F2C763',
    paddingVertical: 11,
    borderRadius: 24,
  },
  signInHeroBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#231008',
  },
  sectionCard: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 16,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.primaryDark,
    letterSpacing: 1.2,
  },
  actionLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.goldDark,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  detailIconBox: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailContent: {
    flex: 1,
  },
  detailLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  detailValue: {
    fontSize: 13.5,
    color: Colors.text,
    fontWeight: '600',
    marginTop: 1,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.borderLight,
    marginVertical: 10,
  },
  datesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 2,
  },
  dateBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.surfaceSecondary,
    padding: 10,
    borderRadius: 10,
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  statNumber: {
    fontSize: 13.5,
    fontWeight: '800',
    color: Colors.text,
  },
  statLabel: {
    fontSize: 10.5,
    color: Colors.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  rowWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  menuRowTextWrap: {
    flex: 1,
    paddingRight: 8,
  },
  menuRowTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: Colors.text,
  },
  menuRowSubtitle: {
    fontSize: 11.5,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  trustBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    backgroundColor: Colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.goldBorder,
  },
  trustBannerText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 12, 24, 0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    fontWeight: '700',
    color: Colors.text,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputLabel: {
    fontFamily: FontFamily.semibold,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 5,
    marginTop: 10,
  },
  input: {
    fontFamily: FontFamily.regular,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    fontSize: 14,
    color: Colors.text,
  },
  twoColInputs: {
    flexDirection: 'row',
    gap: 10,
  },
  saveBtn: {
    marginTop: 20,
    marginBottom: 10,
    backgroundColor: Colors.primary,
    paddingVertical: 13,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  datePickerInput: {
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  datePickerInputText: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    color: Colors.text,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 10,
  },
  segmentBtn: {
    flex: 1,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBtnActive: {
    backgroundColor: Colors.primaryMuted,
    borderColor: Colors.primary,
  },
  segmentBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  segmentBtnTextActive: {
    color: Colors.primary,
    fontWeight: '700',
  },
});

