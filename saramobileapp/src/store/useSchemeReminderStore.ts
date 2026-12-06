import { create } from 'zustand';
import { schemesApi } from '../services/schemesApi';
import { computeDueReminders, type InstallmentReminder } from '../utils/schemeReminders';
import { syncReminderNotifications } from '../services/reminderNotifications';

/** Gold SIP installment reminders shared by the header banner/bell and phone notifications. */
interface SchemeReminderState {
  reminders: InstallmentReminder[];
  lastFetchedAt: number;
  refresh: (opts: { isAuthenticated: boolean; force?: boolean }) => Promise<void>;
  clear: () => void;
}

const MIN_REFRESH_MS = 2 * 60 * 1000;
let inFlight: Promise<void> | null = null;

export const useSchemeReminderStore = create<SchemeReminderState>((set, get) => ({
  reminders: [],
  lastFetchedAt: 0,
  clear: () => {
    set({ reminders: [], lastFetchedAt: 0 });
    void syncReminderNotifications([]);
  },
  refresh: async ({ isAuthenticated, force }) => {
    if (!isAuthenticated) {
      if (get().reminders.length > 0 || get().lastFetchedAt > 0) get().clear();
      return;
    }
    if (!force && Date.now() - get().lastFetchedAt < MIN_REFRESH_MS) return;
    if (inFlight) return inFlight;
    inFlight = (async () => {
      try {
        const schemes = await schemesApi.getMySchemes();
        set({ reminders: computeDueReminders(schemes, new Date()), lastFetchedAt: Date.now() });
        await syncReminderNotifications(schemes);
      } catch {
        // Keep the last known reminders if the network fails
      } finally {
        inFlight = null;
      }
    })();
    return inFlight;
  },
}));
