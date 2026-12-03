import { create } from 'zustand';

export interface CmsAssignedBranch {
  assignmentId: string;
  branchId: string;
  code: string;
  name: string;
  city?: string | null;
  role: string;
  isPrimary: boolean;
}

export interface CmsUser {
  id: string;
  name: string;
  email: string;
  mobile?: string;
  role: string;
  employee_code?: string | null;
  assignedBranches?: CmsAssignedBranch[];
  specialPermissions?: string[];
}

interface AuthState {
  token: string;
  user: CmsUser | null;
  setToken: (token: string) => void;
  setAuth: (token: string, user: CmsUser | null) => void;
  setUser: (user: CmsUser | null) => void;
  clearAuth: () => void;
}

function readStoredUser(): CmsUser | null {
  try {
    const raw = localStorage.getItem('sara_admin_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export const useAuthStore = create<AuthState>((set) => ({
  token: localStorage.getItem('sara_admin_token') || '',
  user: readStoredUser(),
  setToken: (token: string) => {
    if (token) {
      localStorage.setItem('sara_admin_token', token);
    } else {
      localStorage.removeItem('sara_admin_token');
      localStorage.removeItem('sara_admin_user');
    }
    set((state) => ({ token, user: token ? state.user : null }));
  },
  setAuth: (token: string, user: CmsUser | null) => {
    if (token) {
      localStorage.setItem('sara_admin_token', token);
    } else {
      localStorage.removeItem('sara_admin_token');
    }
    if (user) {
      localStorage.setItem('sara_admin_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('sara_admin_user');
    }
    set({ token, user });
  },
  setUser: (user: CmsUser | null) => {
    if (user) {
      localStorage.setItem('sara_admin_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('sara_admin_user');
    }
    set({ user });
  },
  clearAuth: () => {
    localStorage.removeItem('sara_admin_token');
    localStorage.removeItem('sara_admin_user');
    set({ token: '', user: null });
  },
}));
