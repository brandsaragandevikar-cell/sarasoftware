import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { setApiAuthToken } from '../services/api';
import {
  authApi,
  type AssignedBranchPayload,
  type CustomerRegistrationPayload,
} from '../services/authApi';
import { normalizeIndianPhone } from '../utils/phone';
import type { MaritalStatusOption } from '../utils/customerValidation';

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

function getSafeStorage(): StateStorage {
  if (typeof window === 'undefined') {
    return noopStorage;
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    return {
      getItem: (key: string) => window.localStorage.getItem(key),
      setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
      removeItem: (key: string) => window.localStorage.removeItem(key),
    };
  }
  return AsyncStorage;
}

export type UserRole =
  | 'CUSTOMER'
  | 'MANAGER'
  | 'SUPERVISOR'
  | 'PURCHASE_OPERATOR'
  | 'BARCODE_OPERATOR'
  | 'SALES_EXECUTIVE'
  | 'CASHIER'
  | 'ADMIN'
  | 'SUPER_ADMIN';

export interface UserProfile {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  role: UserRole;
  branchId?: string;
  assignedBranches?: AssignedBranchPayload[];
  specialPermissions?: string[];
  employeeCode?: string;
  city: string;
  address: string;
  pincode: string;
  membershipTier: string;
  memberSince: string;
  dob?: string;
  maritalStatus?: MaritalStatusOption | '';
  anniversary?: string;
  panNumber?: string;
  hasGst?: boolean;
  gstNumber?: string;
  registrationCompleted?: boolean;
  biometricEnabled?: boolean;
}

interface AuthState {
  _hasHydrated: boolean;
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  isRegistered: boolean;
  isUnlocked: boolean;
  needsRegistration: boolean;
  savedPin: string | null;
  biometricEnabled: boolean;
  pendingPhone: string | null;
  activeOtp: string | null;

  // Actions
  setHasHydrated: (hasHydrated: boolean) => void;
  sendOtp: (
    phone: string,
  ) => Promise<{ success: boolean; otp?: string; isRegistered?: boolean; error?: string }>;
  verifyOtp: (otp: string) => Promise<{
    success: boolean;
    hasPin?: boolean;
    registrationCompleted?: boolean;
    error?: string;
  }>;
  completeRegistration: (
    payload: CustomerRegistrationPayload,
  ) => Promise<{ success: boolean; hasPin?: boolean; error?: string }>;
  setPin: (pin: string, fullName?: string) => Promise<{ success: boolean; error?: string }>;
  verifyPin: (pin: string) => Promise<boolean>;
  unlockWithBiometric: () => void;
  setBiometricEnabled: (enabled: boolean) => void;
  lockApp: () => void;
  updateProfile: (
    updates: Partial<UserProfile>,
  ) => Promise<{ success: boolean; error?: string }>;
  loginStaff: (identifier: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  refreshStaffProfile: () => Promise<void>;
  logout: () => void;
  resetAccount: () => void;
  isStaff: () => boolean;
  hasRole: (roles: UserRole[]) => boolean;
}

function mapCustomerToProfile(
  customer: any,
  fallbackPhone: string,
  biometricEnabled: boolean,
): UserProfile {
  const createdYear = customer?.createdAt
    ? new Date(customer.createdAt).getFullYear().toString()
    : new Date().getFullYear().toString();
  return {
    id: customer?.id || `SARA-${Math.floor(1000 + Math.random() * 9000)}`,
    fullName: customer?.fullName || 'SARA Royal Patron',
    phone: normalizeIndianPhone(customer?.phone || fallbackPhone),
    email: customer?.email || '',
    role: 'CUSTOMER',
    branchId: customer?.preferredBranchId || undefined,
    city: customer?.city || '',
    address: customer?.address || '',
    pincode: customer?.pincode || '',
    membershipTier: customer?.membershipTier || 'SARA Privilege Member',
    memberSince: createdYear,
    dob: customer?.dateOfBirth || '',
    maritalStatus: customer?.maritalStatus || '',
    anniversary: customer?.anniversaryDate || '',
    panNumber: customer?.panNumber || '',
    hasGst: Boolean(customer?.hasGst),
    gstNumber: customer?.gstNumber || '',
    registrationCompleted: Boolean(customer?.registrationCompleted),
    biometricEnabled: customer?.biometricEnabled ?? biometricEnabled,
  };
}

function extractApiError(err: unknown, fallback: string): string {
  const anyErr = err as { response?: { data?: { message?: string | string[] } }; message?: string };
  const msg = anyErr?.response?.data?.message;
  if (Array.isArray(msg) && msg.length > 0) {
    return msg[0];
  }
  if (typeof msg === 'string' && msg.trim()) {
    return msg;
  }
  return anyErr?.message || fallback;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      _hasHydrated: false,
      user: null,
      token: null,
      isAuthenticated: false,
      isRegistered: false,
      isUnlocked: false,
      needsRegistration: false,
      savedPin: null,
      biometricEnabled: false,
      pendingPhone: null,
      activeOtp: null,

      setHasHydrated: (hasHydrated: boolean) => {
        set({ _hasHydrated: hasHydrated });
      },

      sendOtp: async (phone: string) => {
        const normalized = normalizeIndianPhone(phone);
        try {
          const res = await authApi.sendCustomerOtp(normalized);
          set({
            pendingPhone: normalized,
            activeOtp: res.demoOtp || '123456',
          });
          return {
            success: true,
            otp: res.demoOtp,
            isRegistered: res.isRegistered,
          };
        } catch (err: unknown) {
          return { success: false, error: extractApiError(err, 'Failed to send OTP') };
        }
      },

      verifyOtp: async (enteredOtp: string) => {
        const { pendingPhone, biometricEnabled } = get();
        const phone = pendingPhone || '';
        if (!phone) {
          return { success: false, error: 'Missing mobile number. Please start again.' };
        }

        try {
          const res = await authApi.verifyCustomerOtp(phone, enteredOtp.trim());
          if (!res?.success || !res?.access_token) {
            return { success: false, error: res?.message || 'OTP verification failed' };
          }

          setApiAuthToken(res.access_token);
          const profile = mapCustomerToProfile(res.customer, phone, biometricEnabled);
          const hasPin = Boolean(res.hasPin);
          const registrationCompleted = Boolean(
            res.registrationCompleted ?? res.customer?.registrationCompleted,
          );

          set({
            user: profile,
            token: res.access_token,
            isAuthenticated: hasPin && registrationCompleted,
            isRegistered: hasPin,
            isUnlocked: hasPin && registrationCompleted,
            needsRegistration: !registrationCompleted,
            activeOtp: null,
          });

          return { success: true, hasPin, registrationCompleted };
        } catch (err: unknown) {
          return { success: false, error: extractApiError(err, 'Invalid or expired OTP') };
        }
      },

      completeRegistration: async (payload: CustomerRegistrationPayload) => {
        const current = get();
        const phone = current.user?.phone || current.pendingPhone || '';
        try {
          const res = await authApi.completeCustomerRegistration(payload);
          const customerPayload = res.customer ?? res.data;
          const profile = mapCustomerToProfile(
            customerPayload
              ? { ...customerPayload, phone: customerPayload.phone || phone }
              : {
                  ...current.user,
                  fullName: payload.full_name,
                  email: payload.email,
                  address: payload.address,
                  dateOfBirth: payload.date_of_birth,
                  maritalStatus: payload.marital_status,
                  anniversaryDate: payload.anniversary_date,
                  panNumber: payload.pan_number,
                  hasGst: payload.has_gst,
                  gstNumber: payload.gst_number,
                  registrationCompleted: true,
                  phone,
                },
            phone,
            current.biometricEnabled,
          );
          const hasPin = res.hasPin !== undefined ? Boolean(res.hasPin) : current.isRegistered;

          set({
            user: profile,
            needsRegistration: false,
            isRegistered: hasPin,
            isUnlocked: hasPin && !current.savedPin ? true : current.isUnlocked,
            isAuthenticated: hasPin && !current.savedPin ? true : current.isAuthenticated,
          });

          return { success: true, hasPin };
        } catch (err: unknown) {
          return {
            success: false,
            error: extractApiError(err, 'Could not save your registration details'),
          };
        }
      },

      setPin: async (pin: string, fullName?: string) => {
        const phone = get().user?.phone || get().pendingPhone || '';
        try {
          const res = await authApi.setCustomerPin(phone, pin, fullName);
          if (res?.access_token) {
            setApiAuthToken(res.access_token);
          }
          const profile = mapCustomerToProfile(
            res?.customer || {
              ...get().user,
              fullName: fullName || get().user?.fullName || 'SARA Royal Patron',
              phone,
              registrationCompleted: true,
            },
            phone,
            get().biometricEnabled,
          );

          set({
            user: profile,
            token: res?.access_token || get().token,
            savedPin: pin,
            isRegistered: true,
            isUnlocked: true,
            isAuthenticated: true,
            needsRegistration: false,
            activeOtp: null,
          });
          return { success: true };
        } catch (err: unknown) {
          return { success: false, error: extractApiError(err, 'Failed to save MPIN') };
        }
      },

      verifyPin: async (pin: string) => {
        const { user, pendingPhone, savedPin, biometricEnabled } = get();
        const phone = user?.phone || pendingPhone;
        if (!phone) {
          if (savedPin && pin.trim() === savedPin.trim()) {
            set({ isUnlocked: true, isAuthenticated: true });
            return true;
          }
          return false;
        }

        try {
          const res = await authApi.loginCustomerPin(phone, pin.trim());
          if (res?.success && res?.access_token) {
            if (res.message?.includes('Offline Demo') && savedPin && pin.trim() !== savedPin.trim()) {
              return false;
            }
            setApiAuthToken(res.access_token);
            set({
              user: res.customer ? mapCustomerToProfile(res.customer, phone, biometricEnabled) : user,
              token: res.access_token,
              savedPin: pin.trim(),
              isRegistered: true,
              isUnlocked: true,
              isAuthenticated: true,
              needsRegistration: false,
            });
            return true;
          }
          return false;
        } catch {
          return false;
        }
      },

      unlockWithBiometric: () => {
        set({
          isUnlocked: true,
          isAuthenticated: true,
        });
      },

      setBiometricEnabled: (enabled: boolean) => {
        set((state) => ({
          biometricEnabled: enabled,
          user: state.user ? { ...state.user, biometricEnabled: enabled } : null,
        }));
        if (get().user?.role === 'CUSTOMER') {
          authApi.updateCustomerProfile({ biometric_enabled: enabled }).catch(() => undefined);
        }
      },

      lockApp: () => {
        set({ isUnlocked: false });
      },

      updateProfile: async (updates) => {
        const currentUser = get().user;
        if (!currentUser) {
          return { success: false, error: 'Not signed in' };
        }

        if (currentUser.role === 'CUSTOMER') {
          try {
            const updated = await authApi.updateCustomerProfile({
              ...(updates.fullName !== undefined && { full_name: updates.fullName }),
              ...(updates.email !== undefined && { email: updates.email }),
              ...(updates.city !== undefined && { city: updates.city }),
              ...(updates.address !== undefined && { address: updates.address }),
              ...(updates.pincode !== undefined && { pincode: updates.pincode }),
              ...(updates.dob !== undefined && { date_of_birth: updates.dob }),
              ...(updates.maritalStatus !== undefined && updates.maritalStatus !== ''
                ? { marital_status: updates.maritalStatus }
                : {}),
              ...(updates.anniversary !== undefined && { anniversary_date: updates.anniversary }),
              ...(updates.panNumber !== undefined && { pan_number: updates.panNumber }),
              ...(updates.hasGst !== undefined && { has_gst: updates.hasGst }),
              ...(updates.gstNumber !== undefined && { gst_number: updates.gstNumber }),
            });

            if (updated) {
              set((state) => ({
                user: state.user
                  ? {
                      ...state.user,
                      ...mapCustomerToProfile(updated, state.user.phone, state.biometricEnabled),
                    }
                  : null,
              }));
            } else {
              set((state) => ({
                user: state.user ? { ...state.user, ...updates } : null,
              }));
            }
            return { success: true };
          } catch (err: unknown) {
            return {
              success: false,
              error: extractApiError(err, 'Failed to update profile details'),
            };
          }
        }

        set((state) => ({
          user: state.user ? { ...state.user, ...updates } : null,
        }));
        return { success: true };
      },

      loginStaff: async (identifier: string, pass: string) => {
        try {
          const res = await authApi.staffLogin(identifier, pass);
          if (res?.access_token && res?.user) {
            const role = res.user.role as UserRole;
            const primaryBranch = res.user.assignedBranches?.[0];
            const staffProfile: UserProfile = {
              id: res.user.id,
              fullName: res.user.name,
              phone: res.user.mobile ? normalizeIndianPhone(res.user.mobile) : '+919876543210',
              email: res.user.email,
              role,
              branchId: primaryBranch?.branchId,
              assignedBranches: res.user.assignedBranches || [],
              specialPermissions: res.user.specialPermissions || [],
              employeeCode: res.user.employee_code,
              city: primaryBranch?.city || 'Vadodara (Store Floor)',
              address: primaryBranch?.name || 'SARA Gandevikar Flagship Store',
              pincode: '390007',
              membershipTier: `Staff - ${role.replace(/_/g, ' ')}`,
              memberSince: new Date().getFullYear().toString(),
            };
            setApiAuthToken(res.access_token);
            set({
              user: staffProfile,
              token: res.access_token,
              isAuthenticated: true,
              isRegistered: true,
              isUnlocked: true,
              needsRegistration: false,
            });
            return { success: true };
          }
          return { success: false, error: 'Invalid credentials or user not found' };
        } catch (err: unknown) {
          return { success: false, error: extractApiError(err, 'Login failed') };
        }
      },

      refreshStaffProfile: async () => {
        const current = get().user;
        if (!current || current.role === 'CUSTOMER') return;
        const result = await authApi.getStaffMe();
        if (result.unauthorized) {
          get().logout();
          return;
        }
        const fresh = result.user;
        if (!fresh) return;
        const primaryBranch = fresh.assignedBranches?.[0];
        set({
          user: {
            ...current,
            fullName: fresh.name || current.fullName,
            role: (fresh.role as UserRole) || current.role,
            branchId: primaryBranch?.branchId || current.branchId,
            assignedBranches: fresh.assignedBranches || current.assignedBranches,
            specialPermissions: fresh.specialPermissions || [],
          },
        });
      },

      logout: () => {
        setApiAuthToken(null);
        set({
          user: null,
          token: null,
          isAuthenticated: false,
          isRegistered: false,
          isUnlocked: false,
          needsRegistration: false,
          savedPin: null,
          pendingPhone: null,
          activeOtp: null,
        });
      },

      resetAccount: () => {
        setApiAuthToken(null);
        set({
          user: null,
          token: null,
          isAuthenticated: false,
          isRegistered: false,
          isUnlocked: false,
          needsRegistration: false,
          savedPin: null,
          biometricEnabled: false,
          pendingPhone: null,
          activeOtp: null,
        });
      },

      isStaff: () => {
        const role = get().user?.role;
        return role
          ? [
              'MANAGER',
              'SUPERVISOR',
              'PURCHASE_OPERATOR',
              'BARCODE_OPERATOR',
              'SALES_EXECUTIVE',
              'CASHIER',
              'ADMIN',
              'SUPER_ADMIN',
            ].includes(role)
          : false;
      },

      hasRole: (roles: UserRole[]) => {
        const role = get().user?.role;
        return role ? roles.includes(role) : false;
      },
    }),
    {
      name: 'sara-auth-storage',
      storage: createJSONStorage(() => getSafeStorage()),
      onRehydrateStorage: () => (state, error) => {
        if (error) {
          console.warn('[AuthStore] Rehydration failed:', error);
        }
        if (state) {
          if (state.token) {
            setApiAuthToken(state.token);
          }
          state.setHasHydrated(true);
        } else {
          useAuthStore.getState().setHasHydrated(true);
        }
      },
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
        isRegistered: state.isRegistered,
        needsRegistration: state.needsRegistration,
        savedPin: state.savedPin,
        biometricEnabled: state.biometricEnabled,
        pendingPhone: state.pendingPhone,
      }),
    },
  ),
);

if (typeof setTimeout !== 'undefined') {
  setTimeout(() => {
    if (!useAuthStore.getState()._hasHydrated) {
      useAuthStore.getState().setHasHydrated(true);
    }
  }, 400);
}
