import { api, expect, signIn, test } from './support/app';

test('a collection can be added and edited, but not without a name', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/collections');
  const collections = page.getByRole('table', { name: 'Collections' });
  await page.getByRole('button', { name: 'Add Collection' }).click();
  await page.getByRole('button', { name: 'Save Collection' }).click();
  await expect(page.getByRole('heading', { name: 'New Collection' })).toBeVisible();

  await page.getByPlaceholder('e.g. Bridal 2026').fill('E2E Collection');
  await page.getByPlaceholder('Optional description').fill('First text');
  await page.getByRole('button', { name: 'Save Collection' }).click();
  const row = collections.getByRole('row').filter({ hasText: 'E2E Collection' });
  await expect(row).toContainText('First text');

  await row.getByRole('button').first().click();
  await page.getByPlaceholder('Optional description').fill('Second text');
  await page.getByRole('button', { name: 'Save Collection' }).click();
  await expect(row).toContainText('Second text');
  const { data } = await api(page, '/collections');
  expect(data.filter((c: any) => c.name === '')).toEqual([]);
  expect(data.find((c: any) => c.name === 'E2E Collection')).toMatchObject({ description: 'Second text', image_url: null });
});

test('a supplier can be added, but not without a name', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/masters');
  await page.getByPlaceholder('Supplier Code (e.g. SUP-003)').fill('sup-e2e');
  await page.getByRole('button', { name: 'Save Supplier' }).click();
  await page.waitForTimeout(500);
  const saved = async () => (await api(page, '/masters/suppliers')).data.filter((s: any) => s.code === 'SUP-E2E');
  expect(await saved()).toEqual([]);

  await page.getByPlaceholder('Supplier Legal Name').fill('E2E Supplier');
  await page.getByPlaceholder('Phone').fill('office 12');
  await page.getByPlaceholder('GSTIN (Optional)').fill('abc');
  await page.getByRole('button', { name: 'Save Supplier' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'SUP-E2E' })).toContainText('E2E Supplier');
  expect(await saved()).toMatchObject([{ name: 'E2E Supplier', phone: 'office 12', gstin: 'ABC' }]);
  await expect(page.getByPlaceholder('Supplier Legal Name')).toHaveValue('');
});
