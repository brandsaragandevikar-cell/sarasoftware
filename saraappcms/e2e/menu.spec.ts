import { expect, signIn, test } from './support/app';

test.describe.configure({ mode: 'parallel' });

// 1 step of the spacing is 3.5 px in the CMS: icon 5 steps, padding 2 x (2 + 3.5) steps, line 1 px
const WIDE = 227.5;
const SMALL = 57;

const width = async (locator: import('@playwright/test').Locator) => (await locator.boundingBox())!.width;

test('the button makes the menu as narrow as its icons, and wide again', async ({ page }) => {
  await signIn(page, 'admin');
  const menu = page.getByRole('complementary', { name: 'Menu' });
  const name = menu.getByText('Jewellery Bills');
  const icon = menu.getByRole('link', { name: 'Jewellery Bills' }).locator('svg');
  expect(await width(menu)).toBe(WIDE);
  const iconBefore = await icon.boundingBox();

  await page.getByRole('button', { name: 'Make menu small' }).click();
  await expect.poll(() => width(menu)).toBe(SMALL);
  expect(await width(name)).toBeLessThanOrEqual(1); // only for screen readers
  expect(await icon.boundingBox()).toEqual(iconBefore);

  // The links still have a name, and work
  const bills = menu.getByRole('link', { name: 'Jewellery Bills' });
  await expect(bills).toHaveAttribute('title', 'Jewellery Bills');
  await bills.click();
  await expect(page).toHaveURL(/\/invoices$/);
  await expect.poll(() => width(menu)).toBe(SMALL);

  await page.getByRole('button', { name: 'Make menu wide' }).click();
  await expect.poll(() => width(menu)).toBe(WIDE);
  await expect(bills).not.toHaveAttribute('title');
});

test('the menu stays small after a reload and a new login', async ({ page }) => {
  await signIn(page, 'admin');
  const menu = page.getByRole('complementary', { name: 'Menu' });
  await page.getByRole('button', { name: 'Make menu small' }).click();
  await page.reload();
  await expect.poll(() => width(menu)).toBe(SMALL);

  await page.getByRole('button', { name: 'My account' }).click();
  await page.getByRole('button', { name: 'Sign Out' }).click();
  await signIn(page, 'admin');
  await expect.poll(() => width(menu)).toBe(SMALL);
});

test('on a phone the page gets the room of the small menu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, 'admin');
  await page.getByRole('button', { name: 'Make menu small' }).click();
  await expect.poll(() => width(page.locator('main'))).toBe(390 - SMALL);
  await expect(page.getByRole('button', { name: 'My account' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Make menu wide' })).toBeInViewport({ ratio: 1 });
});
