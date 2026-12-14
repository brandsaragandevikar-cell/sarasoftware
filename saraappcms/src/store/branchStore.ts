import { useEffect } from 'react';
import { create } from 'zustand';
import { API_BASE } from '../utils/api';

const STALE_MS = 10_000;

export interface BranchCounts {
  schemes: number;
  payments: number;
  products: number;
  salesExecutives: number;
  cashiers: number;
  managers: number;
  supervisors?: number;
  purchaseOperators?: number;
  barcodeOperators?: number;
  productManagers?: number;
  priceManagers?: number;
  totalStaff: number;
}

export interface BranchRecord {
  id: string;
  code: string;
  name: string;
  address: string | null;
  city: string | null;
  phone: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  counts?: BranchCounts;
  // Website details (shown on the public showroom page)
  slug?: string | null;
  whatsapp?: string | null;
  email?: string | null;
  opening_hours?: string | null;
  map_url?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  image_url?: string | null;
  website_description?: string | null;
  /** Shown to customers on the website and app (false = staff/CMS only). */
  show_on_website?: boolean;
}

interface BranchState {
  branches: BranchRecord[];
  loading: boolean;
  error: string | null;
  lastFetchedAt: number | null;
  fetchBranches: (options?: { force?: boolean }) => Promise<BranchRecord[]>;
  refreshBranches: () => Promise<BranchRecord[]>;
  clearError: () => void;
}

let inFlightPromise: Promise<BranchRecord[]> | null = null;
let focusListenersRegistered = false;

function extractBranches(payload: unknown): BranchRecord[] {
  if (Array.isArray(payload)) {
    return payload as BranchRecord[];
  }
  if (payload && typeof payload === 'object' && 'data' in payload) {
    const inner = (payload as { data?: unknown }).data;
    if (Array.isArray(inner)) {
      return inner as BranchRecord[];
    }
  }
  return [];
}

/**
 * Shared reactive store for showroom branches across all CMS pages and dropdowns.
 * Updating or creating a branch invalidates and updates every subscribed dropdown immediately.
 */
export const useBranchStore = create<BranchState>((set, get) => ({
  branches: [],
  loading: false,
  error: null,
  lastFetchedAt: null,

  clearError: () => set({ error: null }),

  fetchBranches: async (options) => {
    const force = options?.force ?? false;
    const { lastFetchedAt, branches } = get();
    const isFresh =
      lastFetchedAt !== null && Date.now() - lastFetchedAt < STALE_MS && branches.length > 0;

    if (!force && isFresh) {
      return branches;
    }

    if (!force && inFlightPromise) {
      return inFlightPromise;
    }

    set((state) => ({
      loading: state.branches.length === 0,
      error: null,
    }));

    let request: Promise<BranchRecord[]> | null = null;
    request = (async (): Promise<BranchRecord[]> => {
      try {
        const res = await fetch(`${API_BASE}/branches`);
        if (!res.ok) {
          const errPayload = await res.json().catch(() => ({}));
          const msg =
            errPayload && typeof errPayload === 'object' && 'message' in errPayload
              ? String((errPayload as { message?: unknown }).message || 'Failed to load branches')
              : 'Failed to load branches';
          throw new Error(msg);
        }
        const json: unknown = await res.json();
        const activeList = extractBranches(json).filter(
          (branch) => (branch.status ?? 'ACTIVE') === 'ACTIVE',
        );
        set({
          branches: activeList,
          loading: false,
          error: null,
          lastFetchedAt: Date.now(),
        });
        return activeList;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to load branches';
        set({
          loading: false,
          error: message,
        });
        return get().branches;
      } finally {
        if (inFlightPromise === request) {
          inFlightPromise = null;
        }
      }
    })();

    inFlightPromise = request;
    return request;
  },

  refreshBranches: () => get().fetchBranches({ force: true }),
}));

function registerWindowSync() {
  if (focusListenersRegistered || typeof window === 'undefined') {
    return;
  }
  focusListenersRegistered = true;

  const syncIfVisible = () => {
    if (document.visibilityState === 'visible') {
      void useBranchStore.getState().fetchBranches({ force: false });
    }
  };

  window.addEventListener('focus', syncIfVisible);
  document.addEventListener('visibilitychange', syncIfVisible);
}

/**
 * React hook returning live showroom branches synced across pages and window focus.
 */
export function useSyncedBranches() {
  const branches = useBranchStore((state) => state.branches);
  const loading = useBranchStore((state) => state.loading);
  const error = useBranchStore((state) => state.error);
  const fetchBranches = useBranchStore((state) => state.fetchBranches);
  const refreshBranches = useBranchStore((state) => state.refreshBranches);

  useEffect(() => {
    registerWindowSync();
    void fetchBranches({ force: false });
  }, [fetchBranches]);

  return {
    branches,
    loading,
    error,
    fetchBranches,
    refreshBranches,
  };
}
