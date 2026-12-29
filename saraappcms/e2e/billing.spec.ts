import type { Page } from '@playwright/test';
import { api, expect, field, signIn, test } from './support/app';
import { answer, message, payBalance } from './support/popups';

test.describe.configure({ mode: 'serial' });

const bills = (page: Page) => page.getByRole('table', { name: 'Jewellery Bills' });
const row = (page: Page, text: string) => bills(page).getByRole('row').filter({ hasText: text });
async function bill(page: Page, find: (b: any) => boolean) {
  const { data } = await api(page, '/invoices');
  return data.find(find);
}
const buyer = (b: any) => b.customer?.fullName === 'E2E Buyer';

test('a new bill has the right making charge, GST and total', async ({ page }) => {
  await signIn(page, 'manager');
  await page.goto('/invoices');
  await page.getByRole('button', { name: 'New Jewellery Bill' }).click();
  const form = page.locator('form');
  await form.getByPlaceholder('+91 98980 45120').fill('9800000002');
  await field(form, 'Customer Name').fill('E2E Buyer');
  // The form starts with 10 g of 22K gold. 10 g x 7,100 = 71,000; making 12% = 8,520; GST 3% = 2,386
  await expect(form).toContainText('Making ₹8,520');
  await expect(form).toContainText('Total ₹81,906');

  await form.getByLabel('Split / Mixed Payment').check();
  await form.locator('select').filter({ has: page.locator('option[value=CASH]') }).first().selectOption('CASH');
  for (const amount of await form.getByPlaceholder('Amount (₹)').all()) await amount.fill('');
  await form.getByPlaceholder('Amount (₹)').first().fill('50000');
  await message(page, () => page.getByRole('button', { name: 'Save Jewellery Bill' }).click());

  await expect(row(page, 'E2E Buyer')).toContainText('₹81,906');
  const saved = await bill(page, buyer);
  expect({ gst: saved.gstAmount, total: saved.totalAmount, due: saved.balanceDue, status: saved.status }).toEqual({
    gst: 2386, total: 81906, due: 31906, status: 'PARTIALLY_PAID',
  });
});

test('the balance can be paid', async ({ page }) => {
  await signIn(page, 'manager');
  await page.goto('/invoices');
  const pay = row(page, 'E2E Buyer').getByRole('button', { name: 'Pay Balance (₹31,906)' });
  expect(await payBalance(page, () => pay.click(), '31906', 'CASH')).toContain('₹31,906');
  await expect(pay).toHaveCount(0);
  expect(await bill(page, buyer)).toMatchObject({ status: 'PAID', balanceDue: 0, totalAmount: 81906 });
});

test('a pending bill is cancelled only after a yes', async ({ page }) => {
  const pending = (b: any) => b.invoiceNumber === 'E2E-PENDING-1';
  await signIn(page, 'manager');
  await page.goto('/invoices');
  const cancel = () => row(page, 'E2E-PENDING-1').getByRole('button', { name: 'Cancel' }).click();

  await answer(page, cancel, { yes: false });
  await page.waitForTimeout(500);
  expect((await bill(page, pending)).status).toBe('PENDING');

  await message(page, () => answer(page, cancel, { yes: true }));
  expect((await bill(page, pending)).status).toBe('CANCELLED');
});
