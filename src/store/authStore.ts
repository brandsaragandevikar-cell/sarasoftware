import { create } from 'zustand';

interface AuthState {
  token: string;
  setToken: (token: string) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: localStorage.getItem('sara_admin_token') || '',
  setToken: (token: string) => {
    localStorage.setItem('sara_admin_token', token);
    set({ token });
  },
}));
