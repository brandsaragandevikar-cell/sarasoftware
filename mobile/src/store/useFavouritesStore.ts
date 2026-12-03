import { create } from 'zustand';
import { Product } from '../types';

interface FavouritesState {
  favourites: Product[];
  toggleFavourite: (product: Product) => void;
  isFavourite: (productId: string) => boolean;
  clearFavourites: () => void;
}

export const useFavouritesStore = create<FavouritesState>((set, get) => ({
  favourites: [],
  toggleFavourite: (product: Product) => {
    const { favourites } = get();
    const exists = favourites.some((item) => item.id === product.id);
    if (exists) {
      set({ favourites: favourites.filter((item) => item.id !== product.id) });
    } else {
      set({ favourites: [product, ...favourites] });
    }
  },
  isFavourite: (productId: string) => {
    return get().favourites.some((item) => item.id === productId);
  },
  clearFavourites: () => set({ favourites: [] }),
}));
