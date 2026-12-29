import type { Page } from '@playwright/test';
import { api, expect, signIn, test } from './support/app';

const saved = async (page: Page, list: string, code: string) => (await api(page, `/masters/${list}`)).data.filter((s: any) => s.code === code);

test('a collection can be added and edited, but not without a name', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/collections');
  const collections = page.getByRole('table', { name: 'Collections' });
  await page.getByRole('button', { name: 'Add Collection' }).click();
  await page.getByRole('button', { name: 'Save Collection' }).click();
  await expect(page.getByRole('alert')).toHaveText('Please fill in the name');
  await expect(page.getByLabel('Collection Name')).toBeFocused();

  await page.getByLabel('Collection Name').fill('E2E Collection');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByLabel('Description', { exact: true }).fill('First text');
  await page.getByRole('button', { name: 'Save Collection' }).click();
  const row = collections.getByRole('row').filter({ hasText: 'E2E Collection' });
  await expect(row).toContainText('First text');

  await row.getByRole('button').first().click();
  await expect(page.getByLabel('Collection Name')).toHaveValue('E2E Collection');
  await page.getByLabel('Description', { exact: true }).fill('Second text');
  await page.getByRole('button', { name: 'Save Collection' }).click();
  await expect(row).toContainText('Second text');
  const { data } = await api(page, '/collections');
  expect(data.filter((c: any) => c.name === '')).toEqual([]);
  expect(data.find((c: any) => c.name === 'E2E Collection')).toMatchObject({ description: 'Second text', image_url: null });

  // The next one starts empty
  await page.getByRole('button', { name: 'Add Collection' }).click();
  await expect(page.getByLabel('Collection Name')).toHaveValue('');
});

test('a supplier can be added, but not without a name', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/masters');
  await page.getByLabel('Supplier Code').fill('sup-e2e');
  await page.getByRole('button', { name: 'Save Supplier' }).click();
  await expect(page.getByRole('alert')).toHaveText('Please fill in the name');
  await expect(page.getByLabel('Supplier Legal Name')).toBeFocused();
  expect(await saved(page, 'suppliers', 'SUP-E2E')).toEqual([]);

  await page.getByLabel('Supplier Legal Name').fill('E2E Supplier');
  await page.getByLabel('Phone').fill('office 12');
  await page.getByLabel('GSTIN (Optional)').fill('abc');
  // Another tab and back keeps what was typed
  await page.getByRole('button', { name: /^Departments/ }).click();
  await page.getByRole('button', { name: /^Suppliers/ }).click();
  await expect(page.getByLabel('Supplier Legal Name')).toHaveValue('E2E Supplier');
  await page.getByRole('button', { name: 'Save Supplier' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'SUP-E2E' })).toContainText('E2E Supplier');
  expect(await saved(page, 'suppliers', 'SUP-E2E')).toMatchObject([{ name: 'E2E Supplier', phone: 'office 12', gstin: 'ABC' }]);
  await expect(page.getByLabel('Supplier Legal Name')).toHaveValue('');
});

test('a counter goes to the first branch when no other is chosen, and a refused one keeps its text', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/masters');
  await page.getByRole('button', { name: /^Selling Counters/ }).click();
  const first = (await page.getByLabel('Branch').locator('option').first().getAttribute('value'))!;
  await page.getByLabel('Counter Code').fill('ctr-e2e');
  await page.getByLabel('Counter Name').fill('E2E Counter');
  await page.getByRole('button', { name: 'Create Selling Counter' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'CTR-E2E' })).toContainText('E2E Counter');
  expect(await saved(page, 'counters', 'CTR-E2E')).toMatchObject([{ name: 'E2E Counter', branch: { id: first } }]);
  await expect(page.getByLabel('Counter Code')).toHaveValue('');

  await page.route('**/api/masters/counters', (route) => (route.request().method() === 'POST' ? route.fulfill({ status: 400, json: { message: 'Code is used' } }) : route.fallback()));
  await page.getByLabel('Counter Code').fill('CTR-E2E');
  await page.getByLabel('Counter Name').fill('Second');
  await page.getByRole('button', { name: 'Create Selling Counter' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Code is used' })).toBeVisible();
  await expect(page.getByLabel('Counter Name')).toHaveValue('Second');
});

test('a department is saved for the chosen branch and type', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/masters');
  await page.getByRole('button', { name: /^Departments/ }).click();
  await page.getByRole('button', { name: 'Create Department' }).click();
  await expect(page.getByRole('alert')).toHaveText(['Please fill in the code', 'Please fill in the name']);

  const last = (await page.getByLabel('Branch').locator('option').last().getAttribute('value'))!;
  await page.getByLabel('Branch').selectOption(last);
  await page.getByLabel('Type').selectOption('AUDIT');
  await page.getByLabel('Department Code').fill('dep-e2e');
  await page.getByLabel('Department Name').fill('E2E Department');
  await page.getByRole('button', { name: 'Create Department' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'DEP-E2E' })).toContainText('AUDIT');
  expect(await saved(page, 'departments', 'DEP-E2E')).toMatchObject([{ name: 'E2E Department', type: 'AUDIT', branch: { id: last } }]);
  // The branch stays chosen for the next one, the type starts again at PURCHASE
  await expect(page.getByLabel('Branch')).toHaveValue(last);
  await expect(page.getByLabel('Type')).toHaveValue('PURCHASE');
});

test('when the chosen branch is switched off meanwhile, the branch on the screen is the one that is sent', async ({ page }) => {
  let closed = '';
  let sent: any;
  await page.route('**/api/branches', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    const drop = (list: any[]) => list.filter((b) => b.id !== closed);
    await route.fulfill({ response, json: Array.isArray(json) ? drop(json) : { ...json, data: drop(json.data) } });
  });
  await page.route('**/api/masters/counters', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    sent = route.request().postDataJSON();
    await route.fulfill({ status: 400, json: { message: 'Stopped by the test' } });
  });
  await signIn(page, 'admin');
  await page.goto('/masters');
  await page.getByRole('button', { name: /^Selling Counters/ }).click();
  const branch = page.getByLabel('Branch');
  closed = await branch.inputValue();
  expect(closed).not.toBe('');
  // The list is loaded again when the person comes back to the window later
  await page.clock.setFixedTime(Date.now() + 60_000);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(branch.locator(`option[value="${closed}"]`)).toHaveCount(0);

  await page.getByLabel('Counter Code').fill('ctr-x');
  await page.getByLabel('Counter Name').fill('Any');
  await page.getByRole('button', { name: 'Create Selling Counter' }).click();
  await expect.poll(() => sent?.code).toBe('CTR-X');
  expect(sent.branch_id).not.toBe(closed);
  expect(sent.branch_id).toBe(await branch.inputValue());
});
