import { expect, test as base, type Locator, type Page } from '@playwright/test';

export { expect } from '@playwright/test';

const API = 'http://127.0.0.1:3100/api';
// Test staff of saraappbackend/prisma/seed.ts
const STAFF = { admin: 'admin@sara.com', manager: 'manager@sara.com', cashier: 'cashier@sara.com', sales: 'sales@sara.com' };
const PIXEL = Buffer.from('R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==', 'base64');

/**
 * The tests never leave this PC: photos from the internet are answered with an empty picture.
 * The CMS asks and tells in its own windows, so a pop-up of the browser fails the test.
 */
export const test = base.extend({
  page: async ({ page }, provide) => {
    await page.route((url) => url.hostname !== '127.0.0.1', (route) => route.fulfill({ contentType: 'image/gif', body: PIXEL }));
    const popups: string[] = [];
    page.on('dialog', (popup) => {
      popups.push(popup.message());
      void popup.dismiss();
    });
    await provide(page);
    expect(popups, 'pop-ups of the browser').toEqual([]);
  },
});

export async function signIn(page: Page, who: keyof typeof STAFF): Promise<void> {
  await page.goto('/');
  await fillLogin(page, who);
}

/** Signs in on the login page that is open already. */
export async function fillLogin(page: Page, who: keyof typeof STAFF): Promise<void> {
  await page.getByPlaceholder('+91 98980 45120').fill(STAFF[who]);
  await page.getByPlaceholder('••••••••').fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await page.getByRole('button', { name: 'My account' }).waitFor();
}

/** The box that stands under a label, also where the label is not linked to it. */
export const field = (scope: Locator, label: string): Locator =>
  scope.locator('label').filter({ hasText: label }).locator('xpath=..').locator('input, select, textarea').first();

/** Asks the test backend as the signed-in person. */
export async function api(page: Page, path: string): Promise<{ status: number; data: any }> {
  const token = await page.evaluate(() => localStorage.getItem('sara_admin_token'));
  const res = await page.request.get(API + path, { headers: { Authorization: `Bearer ${token}` } });
  const json = await res.json();
  return { status: res.status(), data: json.data ?? json };
}

/** Saves something as the signed-in person, to prepare a test. */
export async function post(page: Page, path: string, data: object): Promise<void> {
  const token = await page.evaluate(() => localStorage.getItem('sara_admin_token'));
  const res = await page.request.post(API + path, { headers: { Authorization: `Bearer ${token}` }, data });
  if (!res.ok()) throw new Error(`${path}: ${res.status()} ${await res.text()}`);
}
