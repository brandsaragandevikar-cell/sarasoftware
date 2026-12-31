import { expect, signIn, test } from './support/app';

test('the right password opens the Dashboard, and Sign Out leaves it', async ({ page }) => {
  await signIn(page, 'admin');
  await expect(page.getByRole('link', { name: 'Dashboard & Role View' })).toBeVisible();

  await page.getByRole('button', { name: 'My account' }).click();
  await page.getByRole('button', { name: 'Sign Out' }).click();
  await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible();
});

test('a wrong password shows the error and stays on the login page', async ({ page }) => {
  await page.goto('/');
  await page.getByPlaceholder('+91 98980 45120').fill('admin@sara.com');
  await page.getByPlaceholder('••••••••').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByText('Invalid credentials')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible();
});

test('the live build shows no demo logins unless they are switched on', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible();
  await expect(page.getByText('Quick Demo Roles')).toHaveCount(0);
});
