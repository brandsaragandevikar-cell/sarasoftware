import type { Page } from '@playwright/test';
import { api, expect, signIn, test } from './support/app';
import { fixedChartData } from './support/chart-data';
import { fixedDashboard } from './support/dashboard-data';

test.describe.configure({ mode: 'parallel' });

const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const NEW_CARDS = ['Sales Overview', 'Product Category Sales', 'Recent Customers', 'Inventory Status', 'Top Selling Products', 'Gold Booking', 'Gold SIP Scheme', 'Business Insights', 'Alerts & Notifications'];

/** What the drawings of the charts say to a screen reader: there only when the chart is drawn */
const DRAWN = {
  'Sales Overview': /₹[\d,]+, \d orders/,
  'Product Category Sales': /Gold: ₹11,18,250, 45%; Diamond: ₹7,45,500, 30%/,
  'Inventory Status': /In stock: 1,240, 81%; Low stock: 180, 12%; Out of stock: 120, 8%/,
  'Gold rate trend': /Gold 24K/,
  'Products by category': /Rings/,
};

test('a Super Admin sees the whole business, and the two charts of before', async ({ page }) => {
  await fixedChartData(page);
  await fixedDashboard(page);
  await signIn(page, 'admin');
  await expect(page.getByRole('heading', { name: 'Sara Gandevikar Jewellery Overview' })).toBeVisible();

  const total = (name: string) => page.getByRole('group', { name, exact: true });
  await expect(total('Total Sales')).toContainText('₹24,85,000');
  await expect(total('Total Sales')).toContainText('12.5% vs previous 30 days');
  await expect(total('Total Sales').getByLabel('up')).toBeVisible();
  await expect(total('Total Orders')).toContainText('428');
  await expect(total('Total Orders').getByLabel('down')).toBeVisible();
  await expect(total('Total Customers')).toContainText('No earlier customers');
  await expect(total('Avg. Order Value')).toContainText('₹5,806');

  for (const name of [...NEW_CARDS, 'Quick Actions', 'Gold rate trend', 'Products by category', 'Products in the business']) await expect(card(page, name)).toBeVisible();
  await expect(card(page, 'Product Category Sales')).toContainText('₹24.85 L');
  await expect(card(page, 'Product Category Sales').getByRole('listitem')).toHaveText(['Gold45%', 'Diamond30%', 'Silver15%', 'Other10%']);
  await expect(card(page, 'Recent Customers').getByRole('listitem')).toHaveCount(4);
  await expect(card(page, 'Recent Customers')).toContainText('No name');
  await expect(card(page, 'Inventory Status')).toContainText('81%');
  await expect(card(page, 'Top Selling Products').getByRole('listitem').nth(2)).toContainText('No earlier sales');
  await expect(card(page, 'Gold SIP Scheme')).toContainText('₹32,40,000');
  await expect(card(page, 'Business Insights')).toContainText('Gold jewellery is 45% of total sales.');

  // Not saved anywhere yet, so no number is shown
  await expect(card(page, 'Gold Booking')).toContainText('Coming soon');
  expect(await card(page, 'Gold Booking').textContent()).not.toMatch(/\d/);

  // The cards of before made place for the new ones
  await expect(page.getByText('Store Branches')).toHaveCount(0);
  await expect(page.getByText('Allowed Capabilities')).toBeVisible();
});

test('the period and the time of the chart ask the server again', async ({ page }) => {
  const asked = await fixedDashboard(page);
  await signIn(page, 'admin');
  await expect(page.getByText('vs previous 30 days').first()).toBeVisible();
  await page.getByLabel('Period').selectOption({ label: 'Last 12 months' });
  await expect(page.getByText('vs previous 12 months').first()).toBeVisible();
  const sales = card(page, 'Sales Overview');
  await sales.getByRole('button', { name: '1Y' }).click();
  for (const month of ['Feb', 'Apr', 'Jun', 'Aug', 'Oct', 'Dec']) await expect(sales.getByText(month, { exact: true })).toBeVisible();
  await expect(sales.getByRole('button', { name: '1Y' })).toHaveAttribute('aria-pressed', 'true');
  expect([...new Set(asked)].sort()).toEqual(['overview?days=30', 'overview?days=365', 'sales?range=1M', 'sales?range=1Y']);
});

test('alerts: five at first, all on "View All", and a click opens the page', async ({ page }) => {
  await fixedDashboard(page);
  await signIn(page, 'admin');
  const alerts = card(page, 'Alerts & Notifications');
  await expect(alerts.getByRole('listitem')).toHaveCount(5);
  await alerts.getByRole('button', { name: 'View All' }).click();
  await expect(alerts.getByRole('listitem')).toHaveCount(6);
  await alerts.getByRole('link', { name: 'New website enquiry: Pooja Mehta' }).click();
  await expect(page).toHaveURL(/\/website\?tab=inquiries$/);
});

test('a Branch Manager gets real figures from the server, without the pages that are closed to them', async ({ page }) => {
  await signIn(page, 'manager');
  for (const name of NEW_CARDS) await expect(card(page, name)).toBeVisible();
  await expect(card(page, 'Top Selling Products').getByRole('link', { name: 'View all products' })).toHaveCount(0);
  await expect(card(page, 'Quick Actions').getByRole('link')).toHaveText(['New Sale', 'Add Customer']);
  const { status, data } = await api(page, '/dashboard/overview?days=30');
  expect(status).toBe(200);
  await expect(page.getByRole('group', { name: 'Total Orders' })).toContainText(String(data.orders.value));
  expect((await api(page, '/dashboard/overview?days=31')).status).toBe(400);
});

test('a Supervisor has no Gold SIP card, and no link to a page that is closed to them', async ({ page }) => {
  await fixedDashboard(page, { sip: null });
  await page.route('**/api/auth/**', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replaceAll('"SUPER_ADMIN"', '"SUPERVISOR"') });
  });
  await signIn(page, 'admin');
  await expect(card(page, 'Gold Booking')).toBeVisible();
  await expect(card(page, 'Gold SIP Scheme')).toHaveCount(0);
  await expect(card(page, 'Recent Customers').getByRole('link')).toHaveAttribute('href', '/invoices');
  await expect(card(page, 'Alerts & Notifications').getByText('New customer: Riya Shah')).toBeVisible();
  await expect(card(page, 'Alerts & Notifications').getByRole('link', { name: 'New customer: Riya Shah' })).toHaveCount(0);
});

test('a Cashier keeps the Dashboard of before, and the server gives no sales figures', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => r.url().includes('/api/dashboard') && asked.push(r.url()));
  await signIn(page, 'cashier');
  await expect(page.getByText('Store Branches')).toBeVisible();
  await expect(card(page, 'Products by category')).toBeVisible();
  await expect(card(page, 'Quick Actions').getByRole('link')).toHaveText(['New Sale', 'Add Customer']);
  for (const name of NEW_CARDS) await expect(card(page, name)).toHaveCount(0);
  await expect(page.getByLabel('Period')).toHaveCount(0);
  expect(asked).toEqual([]);
  for (const path of ['/dashboard/overview', '/dashboard/sales']) expect((await api(page, path)).status).toBe(403);
});

test('no sales yet: zeros and plain words', async ({ page }) => {
  const none = { value: 0, change: null };
  await fixedDashboard(page, {
    sales: none, orders: none, average: none, customers: none, grewMost: null, recentCustomers: [], topProducts: [], alerts: [],
    kinds: ['Gold', 'Diamond', 'Silver', 'Other'].map((name) => ({ name, value: 0 })), stock: { inStock: 0, low: 0, out: 0 }, sip: { active: 0, paid: 0 },
  });
  await signIn(page, 'admin');
  await expect(page.getByRole('group', { name: 'Total Sales' })).toHaveText(/Total Sales₹0No earlier sales/);
  await expect(page.getByText('No sales in this period')).toHaveCount(3);
  await expect(page.getByText('Nothing new in the last 7 days')).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/NaN|Infinity|undefined|null/);
});

test('when the figures do not load: a message, "Try again", and the charts of before', async ({ page }) => {
  await fixedChartData(page);
  let broken = true;
  await fixedDashboard(page);
  await page.route('**/api/dashboard/**', (route) => (broken ? route.fulfill({ status: 500, json: { message: 'x' } }) : route.fallback()));
  await signIn(page, 'admin');
  const failed = page.getByRole('alert').filter({ hasText: 'The sales figures did not load' });
  await expect(failed).toBeVisible();
  await expect(card(page, 'Gold rate trend')).toBeVisible();
  await expect(card(page, 'Products by category')).toBeVisible();
  await expect(card(page, 'Quick Actions')).toBeVisible();
  broken = false;
  await failed.getByRole('button', { name: 'Try again' }).click();
  await expect(card(page, 'Sales Overview')).toBeVisible();
  await expect(failed).toHaveCount(0);
});

test('New Sale and Add Customer open their windows once', async ({ page }) => {
  await signIn(page, 'admin');
  const bill = page.getByRole('heading', { name: 'Create Itemized Jewellery Invoice' });
  await card(page, 'Quick Actions').getByRole('link', { name: 'New Sale' }).click();
  await expect(page).toHaveURL(/\/invoices$/);
  await expect(bill).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'New Jewellery Bill' })).toBeVisible();
  await expect(bill).toHaveCount(0);

  await page.goto('/');
  await card(page, 'Quick Actions').getByRole('link', { name: 'Add Customer' }).click();
  await expect(page).toHaveURL(/\/customers$/);
  await expect(page.getByRole('heading', { name: 'Register / Link Customer' })).toBeVisible();
});

for (const theme of ['light', 'dark'] as const) {
  for (const width of [390, 820, 1280, 1440]) {
    test(`${theme}, ${width} wide: every card is whole`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript(([t, small]) => {
        localStorage.setItem('sara-cms-theme', t);
        localStorage.setItem('sara-cms-menu', small);
      }, [theme, width < 1000 ? 'small' : 'wide']);
      await fixedChartData(page);
      await fixedDashboard(page);
      await signIn(page, 'admin');
      for (const name of NEW_CARDS) await expect(card(page, name)).toBeVisible();
      for (const [name, spoken] of Object.entries(DRAWN)) await expect(card(page, name).getByRole('img', { name: spoken })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      // Nothing is wider than its card, and no card is wider than the page
      const wide = await page.locator('main').evaluate((main) =>
        [main, ...main.querySelectorAll('section, [role=group]')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.getAttribute('aria-label') ?? e.tagName),
      );
      expect(wide).toEqual([]);
    });
  }
}
