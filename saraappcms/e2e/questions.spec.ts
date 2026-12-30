import type { Page } from '@playwright/test';
import { api, expect, fillLogin, post, signIn, test } from './support/app';

test.describe.configure({ mode: 'parallel' });

const rowOf = (page: Page, name: string) => page.getByRole('table', { name: 'Categories' }).getByRole('row').filter({ hasText: name });
const question = (page: Page) => page.getByRole('dialog', { name: 'Delete this category?' });
const exists = async (page: Page, name: string) => (await api(page, '/categories')).data.some((c: any) => c.name === name);

/** Opens Categories with an own category, and counts the deletes that are sent. */
async function open(page: Page, name: string): Promise<string[]> {
  const deletes: string[] = [];
  page.on('request', (r) => void (r.method() === 'DELETE' && deletes.push(r.url())));
  await signIn(page, 'admin');
  await post(page, '/admin/categories', { name });
  await page.getByRole('link', { name: 'Categories' }).click();
  await expect(rowOf(page, name)).toBeVisible();
  return deletes;
}
const askDelete = (page: Page, name: string) => rowOf(page, name).getByRole('button').last().click();

test('Enter and Escape in a delete question delete nothing, the button does', async ({ page }) => {
  const deletes = await open(page, 'E2E Keys');
  await askDelete(page, 'E2E Keys');
  await expect(question(page)).toContainText('Are you sure you want to delete this category?');
  await expect(question(page).getByRole('button', { name: 'Cancel' })).toBeFocused();
  // A barcode scanner types a code and ends with Enter
  await page.keyboard.type('SARA-RG-001');
  await page.keyboard.press('Enter');
  await expect(question(page)).toBeHidden();

  await askDelete(page, 'E2E Keys');
  await page.keyboard.press('Escape');
  await expect(question(page)).toBeHidden();
  expect(deletes).toEqual([]);

  await askDelete(page, 'E2E Keys');
  await question(page).getByRole('button', { name: 'Delete' }).click();
  await expect(rowOf(page, 'E2E Keys')).toBeHidden();
  expect(deletes).toHaveLength(1);
  expect(await exists(page, 'E2E Keys')).toBe(false);
});

test('the Back button while a delete question is open counts as Cancel', async ({ page }) => {
  const deletes = await open(page, 'E2E Back');
  await askDelete(page, 'E2E Back');
  await expect(question(page)).toBeVisible();
  await page.goBack();
  await expect(question(page)).toBeHidden();
  await expect(page).not.toHaveURL(/categories/);
  await page.waitForLoadState('networkidle');
  expect(deletes).toEqual([]);
  expect(await exists(page, 'E2E Back')).toBe(true);
});

test('the end of the login while a delete question is open counts as Cancel', async ({ page }) => {
  const deletes = await open(page, 'E2E Login End');
  let endLogin!: () => void;
  const held = new Promise<void>((resolve) => (endLogin = resolve));
  await page.route('**/api/auth/me', async (route) => {
    await held;
    await route.fulfill({ status: 401, json: { message: 'Unauthorized' } });
  }, { times: 1 });
  await page.reload();
  await askDelete(page, 'E2E Login End');
  await expect(question(page)).toBeVisible();
  endLogin();
  await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible();
  await expect(question(page)).toBeHidden();

  // After the next login the old question does not come back
  await fillLogin(page, 'admin');
  await expect(rowOf(page, 'E2E Login End')).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(deletes).toEqual([]);
  expect(await exists(page, 'E2E Login End')).toBe(true);
});

test('the page behind a question cannot be clicked', async ({ page }) => {
  await open(page, 'E2E Behind');
  await askDelete(page, 'E2E Behind');
  await expect(question(page)).toBeVisible();
  const add = (await page.getByText('Add Category').boundingBox())!;
  await page.mouse.click(add.x + 5, add.y + 5);
  await question(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'New Category' })).toBeHidden();
});

test('an error stays until it is closed, also a long one on a phone', async ({ page }) => {
  const lines = Array.from({ length: 12 }, (_, i) => `Line ${i + 1}: this category is still used by some products`);
  await page.route('**/api/admin/categories/*', (route) =>
    route.request().method() === 'DELETE' ? route.fulfill({ status: 400, json: { message: lines.join('\n') } }) : route.fallback(),
  );
  await open(page, 'E2E Error');
  await askDelete(page, 'E2E Error');
  await question(page).getByRole('button', { name: 'Delete' }).click();
  const notice = page.getByRole('listitem').filter({ hasText: 'Line 1:' });
  await expect(notice).toBeVisible();
  await page.setViewportSize({ width: 375, height: 667 });
  await page.waitForTimeout(8000);
  await expect(notice).toBeVisible();

  const box = (await notice.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
  expect(box.y).toBeGreaterThanOrEqual(64); // the top bar stays free
  expect(box.y + box.height).toBeLessThanOrEqual(667);
  await notice.getByText('Line 12:').scrollIntoViewIfNeeded();
  await notice.getByRole('button', { name: 'Close message' }).click();
  await expect(notice).toBeHidden();
});

test('more than 10 rows are deleted only after the right number', async ({ page }) => {
  const names = Array.from({ length: 11 }, (_, i) => `E2E Many ${i + 1}`);
  const deletes = await open(page, 'E2E Other');
  await Promise.all(names.map((name) => post(page, '/admin/categories', { name })));
  await page.reload();
  await page.getByLabel('Search in Categories').fill('E2E Many');
  await page.getByLabel('Rows on a page').selectOption('25');
  await expect(rowOf(page, 'E2E Other')).toBeHidden();
  await page.getByRole('table', { name: 'Categories' }).getByRole('checkbox').first().check();
  await page.getByRole('button', { name: /^Delete/ }).click();

  const many = page.getByRole('dialog', { name: 'Delete 11 items?' });
  await expect(many.getByRole('textbox')).toBeFocused();
  await page.keyboard.type('12');
  await page.keyboard.press('Enter');
  await expect(many).toContainText('The number is not the same');
  expect(deletes).toEqual([]);
  await many.getByRole('textbox').fill('11');
  await many.getByRole('button', { name: 'Delete' }).click();
  await expect(rowOf(page, 'E2E Many')).toHaveCount(0);
  expect(deletes).toHaveLength(11);
  expect(await exists(page, 'E2E Other')).toBe(true);
});

test('a request to delete a customer needs a reason', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/users');
  await page.getByRole('row').filter({ hasText: 'sales@sara.com' }).getByRole('button', { name: 'Turn ON' }).click();
  const allow = page.getByRole('dialog', { name: 'Enable Special-Day Billing?' });
  await expect(allow.getByRole('textbox')).toHaveValue('Peak / festival special-day billing assistance');
  await allow.getByRole('button', { name: 'Enable' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'sales@sara.com' }).getByRole('button', { name: 'Turn OFF' })).toBeVisible();
  await post(page, '/customers', { phone: '+919800000077', full_name: 'E2E Leaving' });
  await page.evaluate(() => localStorage.clear());

  const sent: any[] = [];
  page.on('request', (r) => void (r.url().endsWith('/deletion-requests') && r.method() === 'POST' && sent.push(r.postDataJSON())));
  await signIn(page, 'sales');
  await page.goto('/customers');
  await page.getByRole('row').filter({ hasText: 'E2E Leaving' }).getByRole('button', { name: 'Request Delete' }).click();

  const ask = page.getByRole('dialog', { name: 'Ask to delete this customer?' });
  await expect(ask).toContainText('E2E Leaving');
  await expect(ask.getByLabel('Enter reason:')).toBeFocused();
  await page.keyboard.type('   ');
  await page.keyboard.press('Enter');
  await expect(ask).toContainText('Please write a reason');
  expect(sent).toEqual([]);

  await ask.getByLabel('Enter reason:').fill(' Asked by phone ');
  await ask.getByRole('button', { name: 'Send request' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: /request/i })).toBeVisible();
  expect(sent).toEqual([{ reason: 'Asked by phone' }]);
});
