import { api, expect, signIn, test } from './support/app';

test('a Cashier does not see the staff pages, and the server refuses too', async ({ page }) => {
  await signIn(page, 'cashier');
  await expect(page.getByRole('link', { name: 'Jewellery Bills', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Users & Staff' })).toHaveCount(0); // neither in the menu nor on the Dashboard

  await page.goto('/users');
  await expect(page).toHaveURL('/');
  expect((await api(page, '/admin/users')).status).toBe(403);
});

test('an Admin sees the staff pages', async ({ page }) => {
  await signIn(page, 'admin');
  await page.getByRole('link', { name: 'Users & Staff', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Users & Staff Access' })).toBeVisible();
  expect((await api(page, '/admin/users')).status).toBe(200);
});
