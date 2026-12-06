import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import type { SchemeSummary } from './schemesApi';
import { ordinal, reminderNotificationTimes } from '../utils/schemeReminders';

/**
 * Local (on-phone) Gold SIP reminders: scheduled by the app itself, no push server needed.
 * Rescheduled on every refresh, so paying an installment stops the reminders the next time the app opens.
 */
const REMINDER_TYPE = 'gold-sip-reminder';
const CHANNEL_ID = 'gold-sip-reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

async function cancelExisting() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.content.data?.type === REMINDER_TYPE)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

/** Replace all Gold SIP reminders with ones for the schemes' current next installments. */
export async function syncReminderNotifications(
  schemes: Pick<SchemeSummary, 'id' | 'schemeNumber' | 'status' | 'totalInstallmentsPaid' | 'monthlyInstallment' | 'nextDueDate'>[],
  now = new Date(),
) {
  if (Platform.OS === 'web') return;
  try {
    await cancelExisting();
    const active = schemes.filter(
      (s) => s.status === 'ACTIVE' && s.nextDueDate && s.totalInstallmentsPaid >= 1 && s.totalInstallmentsPaid < 10,
    );
    if (active.length === 0) return;
    if (!(await ensurePermission())) return;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Gold SIP reminders',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    for (const s of active) {
      const due = new Date(s.nextDueDate!);
      const n = s.totalInstallmentsPaid + 1;
      const month = due.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'long' });
      const amount = `₹${Math.round(s.monthlyInstallment).toLocaleString('en-IN')}`;
      for (const date of reminderNotificationTimes(due, now)) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Gold SIP installment due',
            body: `Please pay your ${ordinal(n)} installment (${amount}) for ${month} to continue your Gold SIP ${s.schemeNumber}.`,
            data: { type: REMINDER_TYPE, schemeId: s.id },
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL_ID },
        });
      }
    }
  } catch (err) {
    console.warn('[Reminders] Could not schedule Gold SIP reminders', err);
  }
}

/** Open the Gold SIP screen when a reminder is tapped. Returns an unsubscribe function. */
export function listenForReminderTaps(onOpen: (schemeId?: string) => void): () => void {
  if (Platform.OS === 'web') return () => undefined;
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as { type?: string; schemeId?: string } | undefined;
    if (data?.type === REMINDER_TYPE) onOpen(data.schemeId);
  });
  return () => sub.remove();
}
