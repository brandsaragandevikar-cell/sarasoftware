import type { Page } from '@playwright/test';
import * as XLSX from 'xlsx';
import { api, expect, post, signIn, test } from './support/app';

// More products than a page of 500, so every limit on the way shows
const MANY = 520;

test.describe.configure({ mode: 'parallel', timeout: 180_000 });

const table = (page: Page) => page.getByRole('table', { name: 'Products' });

async function addProducts(page: Page, prefix: string) {
  for (let i = 0; i < MANY; i += 100) {
    const products = Array.from({ length: Math.min(100, MANY - i) }, (_, n) => ({ sku: `${prefix}-${i + n + 1}`, name: `${prefix} product` }));
    await post(page, '/admin/products/bulk', { products });
  }
}
const saved = async (page: Page, prefix: string): Promise<any[]> => {
  const { data } = await api(page, `/admin/products?limit=10000&search=${prefix}-`);
  return data.data ?? data;
};

/** Ticks the first 500 products of a search, with the box above the table */
async function select500(page: Page, prefix: string) {
  await page.goto('/products');
  await page.getByLabel('Search in Products').fill(`${prefix}-`);
  await page.getByLabel('Rows on a page').selectOption('500');
  await expect(page.getByText(`1-500 of ${MANY} found`)).toBeVisible();
  await table(page).getByLabel('Select this page').check();
  await expect(page.getByText('500 selected')).toBeVisible();
}

test('all 500 ticked products are changed together', async ({ page }) => {
  await signIn(page, 'admin');
  await addProducts(page, 'E2E-UP');
  await select500(page, 'E2E-UP');
  await page.getByRole('button', { name: 'Edit (500)' }).click();
  await page.locator('label', { hasText: 'Website and mobile app' }).locator('xpath=..').locator('select').selectOption('SHOW');
  await page.getByRole('button', { name: 'Apply Changes' }).click();
  await expect(page.getByText('500 products changed')).toBeVisible();
  await expect.poll(async () => (await saved(page, 'E2E-UP')).filter((p) => p.on_website_app).length, { timeout: 60_000 }).toBe(500);
});

test('all 500 ticked products are deleted, also when the page is left at once', async ({ page }) => {
  await signIn(page, 'admin');
  await addProducts(page, 'E2E-DEL');
  await select500(page, 'E2E-DEL');
  await page.getByRole('button', { name: 'Delete (500)' }).click();
  const ask = page.getByRole('dialog', { name: 'Delete 500 items?' });
  await ask.getByRole('textbox').fill('500');
  const sent = page.waitForRequest((r) => r.url().includes('/admin/products') && r.method() !== 'GET');
  await ask.getByRole('button', { name: 'Delete' }).click();
  await sent;
  await page.reload();
  await expect.poll(async () => (await saved(page, 'E2E-DEL')).length, { timeout: 30_000 }).toBe(MANY - 500);
});

/** The Excel of Download on the Products page, with one column changed in every row */
async function excel(page: Page, products: any[], column: string, value: string) {
  const token = await page.evaluate(() => localStorage.getItem('sara_admin_token'));
  const res = await page.request.post('http://127.0.0.1:3100/api/admin/products/import/export', { headers: { Authorization: `Bearer ${token}` }, data: { product_ids: products.map((p) => p.id) } });
  const book = XLSX.read(await res.body(), { type: 'buffer' });
  const sheet = book.Sheets[book.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, defval: '' });
  const [head, col] = [rows.findIndex((r) => r.includes(column)), rows.find((r) => r.includes(column))!.indexOf(column)];
  for (let r = head + 1; r < rows.length; r++) XLSX.utils.sheet_add_aoa(sheet, [[value]], { origin: { r, c: col } });
  return { name: 'products.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer };
}

test('an Excel changes and deletes all chosen products, also those not shown yet', async ({ page }) => {
  await signIn(page, 'admin');
  await addProducts(page, 'E2E-XL');
  const upload = async (column: string, value: string) => {
    await page.goto('/products/import');
    await page.getByText('Edit existing products').click();
    await page.locator('input[type=file]').first().setInputFiles(await excel(page, await saved(page, 'E2E-XL'), column, value));
    await page.getByRole('button', { name: 'Check File' }).click();
  };

  await upload('Short Description', 'Changed together');
  await page.getByRole('button', { name: `Replace all ${MANY}` }).click();
  await page.getByRole('button', { name: `Submit: ${MANY} replace, 0 add, 0 delete` }).click();
  await expect(page.getByText('Saved. Products before')).toBeVisible({ timeout: 60_000 });
  expect((await saved(page, 'E2E-XL')).filter((p) => p.short_description === 'Changed together')).toHaveLength(MANY);

  await upload('Action', 'DELETE');
  await page.getByLabel(`Delete all ${MANY}`).check();
  await page.getByRole('button', { name: `Submit: 0 replace, 0 add, ${MANY} delete` }).click();
  await page.getByRole('dialog', { name: `Delete ${MANY} products?` }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Saved. Products before')).toBeVisible({ timeout: 60_000 });
  expect(await saved(page, 'E2E-XL')).toHaveLength(0);
});
