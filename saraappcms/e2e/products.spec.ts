import type { Page } from '@playwright/test';
import { expect, signIn, test } from './support/app';
import { answer } from './support/popups';

test.describe.configure({ mode: 'serial' });

const row = (page: Page, sku: string) => page.getByRole('table', { name: 'Products' }).getByRole('row').filter({ hasText: sku });
async function openProducts(page: Page, search: string) {
  await page.goto('/products');
  await page.getByLabel('Search in Products').fill(search);
}

test('a product can be added, found and edited', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/products/bulk');
  await page.getByRole('button', { name: 'Category', exact: true }).click();
  await page.getByRole('listbox').getByRole('option', { name: 'Rings', exact: true }).click();
  await page.getByLabel('Tag No, row 1').fill('E2E-1');
  await page.getByLabel('Item, row 1', { exact: true }).fill('Test Ring');
  await page.getByLabel('Purity').first().selectOption('22K');
  await page.getByLabel('Gross weight, row 1').fill('10');
  await page.getByLabel('Labour percent, row 1').fill('10');
  // 10 g x 7,100 + 10% labour = 78,100; GST 3% = 2,343
  await expect(page.getByLabel('Price of row 1')).toContainText('₹80,443');
  await page.getByRole('button', { name: /^Save/ }).click();
  await expect(page.getByText('1 product saved.')).toBeVisible();

  await openProducts(page, 'E2E-1');
  await expect(row(page, 'E2E-1')).toHaveCount(1);
  await row(page, 'E2E-1').getByRole('button').first().click();
  await expect(page.getByRole('heading', { name: 'Edit Product' })).toBeVisible();
  await page.getByLabel('Item, row 1', { exact: true }).fill('Test Ring Changed');
  await page.getByRole('button', { name: 'Save Product' }).click();
  await expect(page.getByRole('heading', { name: 'Products', exact: true })).toBeVisible();

  await openProducts(page, 'E2E-1');
  await row(page, 'E2E-1').getByRole('button').first().click();
  await expect(page.getByLabel('Item, row 1', { exact: true })).toHaveValue('Test Ring Changed');
});

test('a product is deleted only after a yes', async ({ page }) => {
  await signIn(page, 'admin');
  await openProducts(page, 'E2E-1');
  const askDelete = () => row(page, 'E2E-1').getByRole('button').last().click();

  expect(await answer(page, askDelete, { yes: false })).toContain('delete this product');
  await page.waitForTimeout(500);
  await openProducts(page, 'E2E-1');
  await expect(row(page, 'E2E-1')).toHaveCount(1);

  await answer(page, askDelete, { yes: true });
  await expect(row(page, 'E2E-1')).toHaveCount(0);
  await openProducts(page, 'E2E-1');
  await expect(page.getByLabel('Search in Products')).toHaveValue('E2E-1');
  await expect(row(page, 'E2E-1')).toHaveCount(0);
});

test('a photo that arrives while a question is open stays in the table', async ({ page }) => {
  let finishUpload!: () => void;
  const held = new Promise<void>((resolve) => (finishUpload = resolve));
  await page.route('**/api/admin/products/upload-image', async (route) => {
    await held;
    await route.fulfill({ json: { data: { url: 'https://photos.test/ring.jpg' } } });
  });
  await signIn(page, 'admin');
  await page.goto('/products/bulk');
  await page.getByLabel('Tag No, row 1').fill('E2E-P1');
  await page.getByRole('button', { name: /^Add row/ }).click();
  await page.getByLabel('Tag No, row 2').fill('E2E-P2');
  await page.getByLabel('Tag No, row 1').click();
  await page.locator('input[type=file]').last().setInputFiles({ name: 'ring.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('photo') });
  await page.getByRole('button', { name: 'Remove row 2' }).click();
  const ask = page.getByRole('dialog', { name: 'Remove this row?' });
  await expect(ask).toContainText('Remove row 2 (E2E-P2)?');

  await expect(page.locator('button', { hasText: 'Photos are uploading' })).toBeAttached();
  finishUpload();
  await expect(page.locator('button', { hasText: 'Save all' })).toBeAttached();
  await ask.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByLabel('Tag No, row 2')).toHaveCount(0);
  await expect(page.getByLabel('Tag No, row 1')).toHaveValue('E2E-P1');
  await page.getByLabel('Tag No, row 1').click();
  await expect(page.getByAltText('Photo 1')).toBeVisible();
});

test('the table cannot be cleared while it is being saved', async ({ page }) => {
  let answer!: () => void;
  const held = new Promise<void>((resolve) => (answer = resolve));
  await page.route('**/api/admin/products/bulk', async (route) => {
    await held;
    await route.fulfill({ status: 400, json: { message: 'Stopped by the test' } });
  });
  await signIn(page, 'admin');
  await page.goto('/products/bulk');
  await page.getByRole('button', { name: 'Category', exact: true }).click();
  await page.getByRole('listbox').getByRole('option', { name: 'Rings', exact: true }).click();
  await page.getByLabel('Tag No, row 1').fill('E2E-C1');
  await page.getByLabel('Item, row 1', { exact: true }).fill('Test Ring');
  await page.getByLabel('Purity').first().selectOption('22K');
  await page.getByLabel('Gross weight, row 1').fill('10');
  await page.getByLabel('Labour percent, row 1').fill('10');
  await expect(page.getByLabel('Price of row 1')).toContainText('₹80,443');
  const clear = page.getByRole('button', { name: 'Clear table' });
  await expect(clear).toBeEnabled();
  await page.getByRole('button', { name: /^Save/ }).click();
  await expect(page.getByLabel('Tag No, row 1')).toBeDisabled();
  await expect(clear).toBeDisabled();
  answer();
  await expect(page.getByText('Stopped by the test')).toBeVisible();
  await expect(clear).toBeEnabled();
  await expect(page.getByLabel('Tag No, row 1')).toHaveValue('E2E-C1');
});

test('the box for a fixed price is 130 pixels wide', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/products/bulk');
  const row = page.locator('tr[data-row="0"]');
  for (const metal of ['SILVER', 'GOLD']) {
    await row.locator('[data-col="material"]').selectOption(metal);
    await row.getByLabel('Purity').selectOption({ label: 'Fixed' });
    const box = row.getByLabel('Price incl. GST, row 1');
    await expect(box).toBeVisible();
    for (const screen of [1280, 1920, 2560]) {
      await page.setViewportSize({ width: screen, height: 900 });
      expect((await box.boundingBox())!.width, `screen of ${screen}`).toBe(130);
    }
    // The hint and a price in crores can be read
    for (const text of ['', '99999.50', '123456789.00']) {
      await box.fill(text);
      expect(await box.evaluate((e: HTMLInputElement) => {
        const style = getComputedStyle(e);
        const draw = document.createElement('canvas').getContext('2d')!;
        const look = e.value ? style : getComputedStyle(e, '::placeholder');
        draw.font = `${look.fontWeight} ${look.fontSize} ${look.fontFamily}`;
        return draw.measureText(e.value || e.placeholder).width <= e.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      }), text || 'hint').toBe(true);
    }
  }
});
