import { api } from './api';
import type { MaritalStatusOption } from '../utils/customerValidation';

export interface CustomerProfilePayload {
  id: string;
  phone: string;
  fullName: string;
  email?: string | null;
  city?: string | null;
  address?: string | null;
  pincode?: string | null;
  dateOfBirth?: string | null;
  maritalStatus?: MaritalStatusOption | null;
  anniversaryDate?: string | null;
  panNumber?: string | null;
  hasGst?: boolean;
  gstNumber?: string | null;
  registrationCompleted?: boolean;
  role: string;
  membershipTier: string;
  registrationSource?: string;
  isPhoneVerified?: boolean;
  biometricEnabled?: boolean;
  preferredBranchId?: string | null;
  createdAt?: string;
}

export interface CustomerRegistrationPayload {
  full_name: string;
  address?: string;
  email?: string;
  date_of_birth?: string;
  marital_status?: MaritalStatusOption;
  anniversary_date?: string;
  pan_number?: string;
  has_gst?: boolean;
  gst_number?: string;
}

export interface CustomerAuthResponse {
  success: boolean;
  message: string;
  hasPin?: boolean;
  isRegistered?: boolean;
  registrationCompleted?: boolean;
  access_token?: string;
  demoOtp?: string;
  customer?: CustomerProfilePayload;
  data?: CustomerProfilePayload;
}

export interface AssignedBranchPayload {
  assignmentId: string;
  branchId: string;
  code: string;
  name: string;
  city?: string | null;
  role: string;
  isPrimary: boolean;
}

export interface StaffLoginResponse {
  access_token: string;
  user: {
    id: string;
    email: string;
    name: string;
    mobile?: string;
    employee_code?: string;
    role:
      | 'SUPER_ADMIN'
      | 'ADMIN'
      | 'MANAGER'
      | 'SUPERVISOR'
      | 'SALES_EXECUTIVE'
      | 'CASHIER'
      | 'PURCHASE_OPERATOR'
      | 'BARCODE_OPERATOR';
    status: string;
    assignedBranches?: AssignedBranchPayload[];
    specialPermissions?: string[];
  };
}

function isNetworkFailure(err: unknown): boolean {
  const anyErr = err as { response?: unknown; message?: string; code?: string };
  return (
    !anyErr?.response &&
    (anyErr?.message === 'Network Error' ||
      anyErr?.code === 'ERR_NETWORK' ||
      anyErr?.code === 'ECONNABORTED')
  );
}

export const authApi = {
  // Customer Auth
  sendCustomerOtp: async (
    phone: string,
  ): Promise<{
    success: boolean;
    demoOtp: string;
    isRegistered?: boolean;
    registrationCompleted?: boolean;
  }> => {
    try {
      const res = await api.post('/customer/auth/send-otp', { phone });
      const data = res.data?.data ?? res.data;
      return {
        success: true,
        demoOtp: data.demoOtp || '123456',
        isRegistered: Boolean(data.isRegistered),
        registrationCompleted: Boolean(data.registrationCompleted),
      };
    } catch (err) {
      if (isNetworkFailure(err)) {
        return {
          success: true,
          demoOtp: '123456',
          isRegistered: false,
          registrationCompleted: false,
        };
      }
      throw err;
    }
  },

  verifyCustomerOtp: async (phone: string, otp: string): Promise<CustomerAuthResponse> => {
    try {
      const res = await api.post('/customer/auth/verify-otp', { phone, otp });
      return res.data?.customer ? res.data : (res.data?.data ?? res.data);
    } catch (err) {
      if (isNetworkFailure(err)) {
        return {
          success: true,
          message: 'OTP verified (Offline Demo)',
          hasPin: false,
          registrationCompleted: false,
          access_token: `demo-token-${Date.now()}`,
          customer: {
            id: 'CUST-DEMO-101',
            phone,
            fullName: 'SARA Royal Patron',
            role: 'CUSTOMER',
            membershipTier: 'SARA Privilege Member',
            registrationCompleted: false,
          },
        };
      }
      throw err;
    }
  },

  completeCustomerRegistration: async (
    payload: CustomerRegistrationPayload,
  ): Promise<CustomerAuthResponse> => {
    try {
      const res = await api.post('/customer/auth/register', payload);
      return res.data;
    } catch (err) {
      if (isNetworkFailure(err)) {
        return {
          success: true,
          message: 'Registration saved (Offline Demo)',
          hasPin: false,
          registrationCompleted: true,
          customer: {
            id: 'CUST-DEMO-101',
            phone: '',
            fullName: payload.full_name,
            email: payload.email || null,
            address: payload.address || null,
            dateOfBirth: payload.date_of_birth || null,
            maritalStatus: payload.marital_status || null,
            anniversaryDate:
              payload.marital_status === 'MARRIED' ? payload.anniversary_date || null : null,
            panNumber: payload.pan_number || null,
            hasGst: Boolean(payload.has_gst),
            gstNumber: payload.has_gst ? payload.gst_number || null : null,
            registrationCompleted: true,
            role: 'CUSTOMER',
            membershipTier: 'SARA Privilege Member',
          },
        };
      }
      throw err;
    }
  },

  setCustomerPin: async (
    phone: string,
    pin: string,
    fullName?: string,
  ): Promise<CustomerAuthResponse> => {
    try {
      const res = await api.post('/customer/auth/set-pin', {
        phone,
        pin,
        ...(fullName?.trim() ? { full_name: fullName.trim() } : {}),
      });
      return res.data?.customer ? res.data : (res.data?.data ?? res.data);
    } catch (err) {
      if (isNetworkFailure(err)) {
        return {
          success: true,
          message: 'PIN set (Offline Demo)',
          access_token: `demo-token-${Date.now()}`,
          customer: {
            id: 'CUST-DEMO-101',
            phone,
            fullName: fullName || 'SARA Royal Patron',
            role: 'CUSTOMER',
            membershipTier: 'SARA Privilege Gold',
            registrationCompleted: true,
          },
        };
      }
      throw err;
    }
  },

  loginCustomerPin: async (phone: string, pin: string): Promise<CustomerAuthResponse> => {
    try {
      const res = await api.post('/customer/auth/login-pin', { phone, pin });
      return res.data?.customer ? res.data : (res.data?.data ?? res.data);
    } catch (err) {
      if (isNetworkFailure(err)) {
        return {
          success: true,
          message: 'MPIN verified (Offline Demo)',
          access_token: `demo-token-${Date.now()}`,
          customer: {
            id: 'CUST-DEMO-101',
            phone,
            fullName: 'SARA Royal Patron',
            role: 'CUSTOMER',
            membershipTier: 'SARA Privilege Gold',
            registrationCompleted: true,
          },
        };
      }
      throw err;
    }
  },

  updateCustomerProfile: async (updates: {
    full_name?: string;
    email?: string;
    city?: string;
    address?: string;
    pincode?: string;
    date_of_birth?: string;
    marital_status?: MaritalStatusOption;
    anniversary_date?: string;
    pan_number?: string;
    has_gst?: boolean;
    gst_number?: string;
    biometric_enabled?: boolean;
  }): Promise<CustomerProfilePayload | null> => {
    try {
      const res = await api.patch('/customer/auth/me', updates);
      return res.data?.data?.data ?? res.data?.data ?? null;
    } catch (err) {
      if (isNetworkFailure(err)) {
        return null;
      }
      throw err;
    }
  },

  // Staff Login & Profile Refresh
  staffLogin: async (identifier: string, pass: string): Promise<StaffLoginResponse> => {
    const res = await api.post('/auth/login', { email: identifier, password: pass });
    const data = res.data?.data ?? res.data;
    return data;
  },

  getStaffMe: async (): Promise<
    | { unauthorized: true }
    | { unauthorized: false; user: StaffLoginResponse['user'] | null }
  > => {
    try {
      const res = await api.get('/auth/me');
      return { unauthorized: false, user: res.data?.data ?? res.data ?? null };
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 401 || status === 403) {
        return { unauthorized: true };
      }
      return { unauthorized: false, user: null };
    }
  },
};
