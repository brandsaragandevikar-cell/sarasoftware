import type { Page } from '@playwright/test';

const HOUR = 3_600_000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();
const day = (daysAgo: number) => new Date(Date.now() + 5.5 * HOUR - daysAgo * 24 * HOUR).toISOString().slice(0, 10);
const LONG = 'Traditional 22K Gold Temple Necklace with Rubies, Emeralds and Pearls';

export const overview = (days = 30) => ({
  days,
  sales: { value: 2485000, change: 12.5 },
  orders: { value: 428, change: -8.3 },
  customers: { value: 3250, change: null },
  average: { value: 5806.07, change: 0 },
  kinds: [
    { name: 'Gold', value: 1118250 },
    { name: 'Diamond', value: 745500 },
    { name: 'Silver', value: 372750 },
    { name: 'Other', value: 248500 },
  ],
  grewMost: { name: 'Bangles', more: 125000 },
  recentCustomers: [
    { name: 'Neha Sharma', amount: 120000, at: ago(49) },
    { name: 'Venkatanarasimharajuvaripeta Subramaniam Iyer', amount: 85000, at: ago(74) },
    { name: '', amount: 62000, at: ago(122) },
    { name: 'Amit Desai', amount: 48000, at: ago(170) },
  ],
  topProducts: [
    { name: LONG, photo: '/uploads/no-such-photo.jpg', value: 650000, change: 18 },
    { name: 'Diamond Ring', photo: null, value: 520000, change: -15 },
    { name: 'Gold Bangles', photo: 'https://photos.example/bangles.jpg', value: 380000, change: null },
  ],
  stock: { inStock: 1240, low: 180, out: 120 },
  sip: { active: 96, paid: 3240000 } as { active: number; paid: number } | null,
  alerts: [
    { kind: 'LAST_PIECE', name: 'Gold Bangles', at: ago(1.2) },
    { kind: 'NEW_CUSTOMER', name: 'Riya Shah', at: ago(2.2) },
    { kind: 'BILL_PAYMENT', name: 'Neha Sharma', amount: 85000, at: ago(3.2) },
    { kind: 'BILL_WAITING', name: 'Amit Desai', amount: 48000, at: ago(5.2) },
    { kind: 'SIP_PAYMENT', name: 'Riya Shah', amount: 2000, at: ago(30) },
    { kind: 'ENQUIRY', name: 'Pooja Mehta', at: ago(50) },
  ],
});

/** Answers of the server for the Dashboard with fixed figures. Gives the list of what the page asked for. */
export async function fixedDashboard(page: Page, change: object = {}): Promise<string[]> {
  const asked: string[] = [];
  await page.route('**/api/dashboard/**', (route) => {
    const url = new URL(route.request().url());
    asked.push(url.pathname.split('/').pop() + url.search);
    const range = url.searchParams.get('range');
    const points = Array.from({ length: 30 }, (_, i) => ({ from: day(29 - i), to: day(29 - i), value: ((i * 37) % 90) * 1000 + i * 1500, orders: (i % 4) + 1 }));
    const months = Array.from({ length: 12 }, (_, i) => ({ from: `2026-${String(i + 1).padStart(2, '0')}-01`, to: `2026-${String(i + 1).padStart(2, '0')}-28`, value: 1500000 + i * 90000, orders: 30 + i }));
    const data = range ? { range, points: range === '1M' ? points : months } : { ...overview(Number(url.searchParams.get('days'))), ...change };
    return route.fulfill({ json: { success: true, message: 'ok', data } });
  });
  return asked;
}
