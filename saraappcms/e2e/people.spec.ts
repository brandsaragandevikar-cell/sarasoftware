import { expect, field, post, signIn, test } from './support/app';
import { notice } from './support/popups';

test.describe.configure({ mode: 'parallel' });

test('a customer who exists already is shown as something to look at, a new one as done', async ({ page }) => {
  await signIn(page, 'admin');
  await post(page, '/customers', { phone: '+919800000081', full_name: 'E2E Known' });
  await page.goto('/customers');
  const register = async (phone: string, name: string) => {
    await page.getByRole('button', { name: 'Register Customer' }).click();
    const form = page.locator('form');
    await field(form, 'Mobile Number').fill(phone);
    await field(form, 'Full Name').fill(name);
    await form.getByRole('button', { name: 'Save Customer' }).click();
  };
  await register('9800000081', 'E2E Known');
  await expect(notice(page, 'warning')).toContainText('Existing customer found');
  await expect(notice(page, 'success')).toHaveCount(0);
  // It lies over the button for some seconds, longer when the computer is busy
  await page.getByRole('button', { name: 'Close message' }).click();
  await expect(notice(page, 'warning')).toHaveCount(0);
  await register('9800000082', 'E2E New');
  await expect(notice(page, 'success')).toHaveCount(1);
});

test('the same in Users & Staff', async ({ page }) => {
  await signIn(page, 'admin');
  await post(page, '/customers', { phone: '+919800000083', full_name: 'E2E Known Too' });
  await page.goto('/users');
  await page.getByRole('button', { name: 'Create Person / Staff' }).click();
  const form = page.locator('form');
  await field(form, 'Role').selectOption('CUSTOMER');
  await field(form, 'Full Name').fill('E2E Known Too');
  await field(form, 'Mobile Number').fill('9800000083');
  await form.getByRole('button', { name: 'Create Account' }).click();
  await expect(notice(page, 'warning')).toContainText('Customer already exists');
  await expect(notice(page, 'success')).toHaveCount(0);
});
