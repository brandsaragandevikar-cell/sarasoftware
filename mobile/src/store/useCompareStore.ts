import { create } from 'zustand';
import { Product } from '../types';

interface CompareState {
  compareList: Product[];
  addToCompare: (product: Product) => { success: boolean; message?: string };
  removeFromCompare: (productId: string) => void;
  isInCompare: (productId: string) => boolean;
  clearCompare: () => void;
}

export const useCompareStore = create<CompareState>((set, get) => ({
  compareList: [],
  addToCompare: (product: Product) => {
    const { compareList } = get();
    if (compareList.some((item) => item.id === product.id)) {
      set({ compareList: compareList.filter((item) => item.id !== product.id) });
      return { success: true, message: 'Removed from comparison' };
    }
    if (compareList.length >= 4) {
      return { success: false, message: 'You can compare up to 4 items at a time' };
    }
    set({ compareList: [...compareList, product] });
    return { success: true, message: 'Added to comparison' };
  },
  removeFromCompare: (productId: string) => {
    set({ compareList: get().compareList.filter((item) => item.id !== productId) });
  },
  isInCompare: (productId: string) => {
    return get().compareList.some((item) => item.id === productId);
  },
  clearCompare: () => set({ compareList: [] }),
}));
