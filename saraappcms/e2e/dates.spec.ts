import { expect, field, signIn, test } from './support/app';

test.describe.configure({ mode: 'parallel' });
test.use({ timezoneId: 'America/New_York' });

test('a purchase suggests the day in India as bill date', async ({ page }) => {
  await signIn(page, 'admin');
  await page.clock.setFixedTime('2026-12-31T19:00:00Z'); // 1 January, 12:30 am in India
  await page.goto('/purchase-inwards');
  await page.getByRole('button', { name: 'New Purchase Inward' }).click();
  await expect(field(page.locator('main'), 'Bill Date')).toHaveValue('2027-01-01');
});

test('the start of a planned rate is read as Indian time', async ({ page }) => {
  let sent: any;
  await page.route('**/api/admin/rates/versions', async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ status: 400, json: { message: 'Stopped by the test' } });
  });
  await signIn(page, 'admin');
  await page.goto('/rates');
  await page.getByLabel('PLATINUM 950 rate').fill('32100');
  await page.getByRole('row').filter({ hasText: 'PLATINUM' }).getByRole('button', { name: 'Update Rate' }).click();
  await page.getByLabel('Start (empty = now)').fill('2027-01-15T10:00');
  await page.getByRole('button', { name: 'Plan rates' }).click();
  await expect.poll(() => sent?.effective_from).toBe('2027-01-15T04:30:00.000Z');
});
