import { create } from 'zustand';

/** The menu at the left shows icons and names, or icons only. Each browser remembers what was chosen; wide at first. */
const KEY = 'sara-cms-menu';

function readSmall(): boolean {
  try {
    return localStorage.getItem(KEY) === 'small';
  } catch {
    return false;
  }
}

export const useMenuStore = create<{ small: boolean; toggle: () => void }>((set, get) => ({
  small: readSmall(),
  toggle: () => {
    const small = !get().small;
    set({ small });
    try {
      localStorage.setItem(KEY, small ? 'small' : 'wide');
    } catch {
      /* storage unavailable (private mode): the choice still applies for this visit */
    }
  },
}));
