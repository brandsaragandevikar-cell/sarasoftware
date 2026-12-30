import type { Page } from '@playwright/test';
import { api, expect, field, signIn, test } from './support/app';
import { answer, message, notice, payBalance } from './support/popups';

test.describe.configure({ mode: 'serial' });

const bills = (page: Page) => page.getByRole('table', { name: 'Jewellery Bills' });
const row = (page: Page, text: string) => bills(page).getByRole('row').filter({ hasText: text });
async function bill(page: Page, find: (b: any) => boolean) {
  const { data } = await api(page, '/invoices');
  return data.find(find);
}
const buyer = (b: any) => b.customer?.fullName === 'E2E Buyer';

test('a new bill has the right making charge, GST and total', async ({ page }) => {
  await signIn(page, 'manager');
  await page.goto('/invoices');
  await page.getByRole('button', { name: 'New Jewellery Bill' }).click();
  const form = page.locator('form');
  await form.getByPlaceholder('+91 98980 45120').fill('9800000002');
  await field(form, 'Customer Name').fill('E2E Buyer');
  // The form starts with 10 g of 22K gold. 10 g x 7,100 = 71,000; making 12% = 8,520; GST 3% = 2,386
  await expect(form).toContainText('Making ₹8,520');
  await expect(form).toContainText('Total ₹81,906');

  await form.getByLabel('Split / Mixed Payment').check();
  await form.locator('select').filter({ has: page.locator('option[value=CASH]') }).first().selectOption('CASH');
  for (const amount of await form.getByPlaceholder('Amount (₹)').all()) await amount.fill('');
  await form.getByPlaceholder('Amount (₹)').first().fill('50000');
  await message(page, () => page.getByRole('button', { name: 'Save Jewellery Bill' }).click());

  await expect(row(page, 'E2E Buyer')).toContainText('₹81,906');
  const saved = await bill(page, buyer);
  expect({ gst: saved.gstAmount, total: saved.totalAmount, due: saved.balanceDue, status: saved.status }).toEqual({
    gst: 2386, total: 81906, due: 31906, status: 'PARTIALLY_PAID',
  });
});

test('a refused balance payment keeps the window open, and two quick clicks pay once', async ({ page }) => {
  const sent: any[] = [];
  let answers = 0;
  let send!: () => void;
  const held = new Promise<void>((resolve) => (send = resolve));
  await page.route('**/api/invoices/*/payments', async (route) => {
    sent.push(route.request().postDataJSON());
    if (sent.length > 1) await held;
    answers += 1;
    await route.fulfill(answers === 1 ? { status: 400, json: { message: 'The day is closed' } } : { json: { message: 'Payment saved by the test' } });
  });
  await signIn(page, 'manager');
  await page.goto('/invoices');
  await row(page, 'E2E Buyer').getByRole('button', { name: /^Pay Balance/ }).click();
  const pay = page.getByRole('dialog', { name: 'Balance payment' });
  const amount = pay.getByLabel('Amount');
  const save = pay.getByRole('button', { name: 'Save payment' });
  await expect(pay).toContainText('Due: ₹31,906');
  await expect(amount).toHaveValue('31906');
  await expect(pay.getByLabel('Payment mode')).toHaveValue('UPI');

  for (const [typed, problem] of [['', 'Enter a valid positive amount'], ['0', 'Enter a valid positive amount'], ['40000', 'The balance is ₹31,906']]) {
    await amount.fill(typed);
    await save.click();
    await expect(pay.getByRole('alert')).toHaveText(problem);
  }
  expect(sent).toEqual([]);

  await amount.fill('1000');
  await pay.getByLabel('Payment mode').selectOption('CARD');
  await save.click();
  await expect(pay.getByRole('alert')).toHaveText('The day is closed');
  await expect(amount).toHaveValue('1000');
  await expect(pay.getByLabel('Payment mode')).toHaveValue('CARD');

  await save.dblclick();
  await expect(pay.getByRole('button', { name: 'Saving...' })).toBeDisabled();
  // Escape does not close the window while the payment is on its way
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(pay).toBeVisible();
  send();
  await expect(pay).toBeHidden();
  await expect(page.getByRole('listitem').filter({ hasText: 'Payment saved by the test' })).toBeVisible();
  const right = { payment_mode: 'CARD', amount: 1000 };
  expect(sent).toEqual([right, right]);
});

test('no answer to a balance payment: it may be saved already, so the window does not offer to pay again', async ({ page }) => {
  let sent = 0;
  await page.route('**/api/invoices/*/payments', (route) => {
    sent += 1;
    return route.abort('connectionreset');
  });
  await signIn(page, 'manager');
  await page.goto('/invoices');
  await row(page, 'E2E Buyer').getByRole('button', { name: /^Pay Balance/ }).click();
  const pay = page.getByRole('dialog', { name: 'Balance payment' });
  await pay.getByLabel('Amount').fill('1000');
  const reloaded = page.waitForResponse((r) => /\/api\/invoices\?/.test(r.url()));
  await pay.getByRole('button', { name: 'Save payment' }).click();
  await expect(pay).toBeHidden();
  await expect(notice(page, 'error')).toContainText('The payment may be saved already');
  await reloaded;
  expect(sent).toBe(1);
});

test('a WhatsApp message that was not delivered is an error, not a success', async ({ page }) => {
  let answer = { success: false, message: 'WhatsApp delivery failed: number not on WhatsApp' };
  await page.route('**/api/invoices/*/send-whatsapp', (route) => route.fulfill({ json: answer }));
  await page.route('**/api/invoices/*/whatsapp/wa-1/retry', (route) => route.fulfill({ json: { success: false, message: 'Retry failed: still not on WhatsApp' } }));
  await page.route(/\/api\/invoices\?/, async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    for (const b of json.data) b.whatsappDeliveries = [{ id: 'wa-1', status: 'FAILED' }];
    await route.fulfill({ response, json });
  });
  await signIn(page, 'manager');
  await page.goto('/invoices');
  const send = async () => {
    await row(page, 'E2E Buyer').getByRole('button', { name: 'WhatsApp' }).click();
    await page.getByRole('button', { name: 'Send Invoice PDF' }).click();
  };
  await send();
  await expect(notice(page, 'error')).toContainText('number not on WhatsApp');
  await row(page, 'E2E Buyer').getByRole('button', { name: 'Retry WA' }).click();
  await expect(notice(page, 'error').filter({ hasText: 'Retry failed' })).toBeVisible();
  await expect(notice(page, 'success')).toHaveCount(0);

  answer = { success: true, message: 'Invoice sent on WhatsApp' };
  await send();
  await expect(notice(page, 'success')).toContainText('Invoice sent on WhatsApp');
  // The list may still be loading when the test ends
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('after a reversal the piece goes back in stock only when that is chosen', async ({ page }) => {
  const reversed: any[] = [];
  const restocked: any[] = [];
  await page.route('**/api/invoices/*/reverse', async (route) => {
    reversed.push(route.request().postDataJSON());
    await route.fulfill({ json: { message: `Reversal ${reversed.length} saved`, data: { id: 'rev-1' } } });
  });
  await page.route('**/api/invoices/reversals/rev-1/restock', async (route) => {
    restocked.push(route.request().postDataJSON());
    await route.fulfill({ json: { message: 'Restocked' } });
  });
  await signIn(page, 'admin');
  await page.goto('/invoices');
  const reverse = page.getByRole('dialog', { name: 'Reverse this bill?' });
  const restock = page.getByRole('dialog', { name: 'Put the piece back in stock?' });
  const start = async () => {
    await row(page, 'E2E Buyer').getByRole('button', { name: 'Reverse' }).click();
    await reverse.getByRole('textbox').fill('Wrong size');
    await reverse.getByRole('button', { name: 'Reverse bill' }).click();
    await expect(restock).toBeVisible();
  };
  const saved = (n: number) => expect(page.getByRole('listitem').filter({ hasText: `Reversal ${n} saved` })).toBeVisible();

  // A barcode scanner types a code and ends with Enter: that is no reason and no yes
  await row(page, 'E2E Buyer').getByRole('button', { name: 'Reverse' }).click();
  await expect(reverse.getByRole('textbox')).toBeFocused();
  await page.keyboard.type('SARA-RG-001');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await expect(reverse).toBeVisible();
  expect(reversed).toEqual([]);
  await reverse.getByRole('button', { name: 'Cancel' }).click();

  await start();
  await restock.getByRole('button', { name: 'Keep for inspection' }).click();
  await saved(1);
  await start();
  await page.keyboard.press('Escape');
  await saved(2);
  expect(restocked).toEqual([]);
  await start();
  await restock.getByRole('button', { name: 'Restock to counter' }).click();
  await saved(3);
  expect(restocked).toEqual([{ restock_decision: 'RESTOCK_TO_COUNTER', inspection_note: 'Verified physically intact at return desk' }]);
  expect(reversed).toEqual(Array(3).fill({ reason: 'Wrong size', reversal_type: 'RETURN' }));
});

test('when only the restock fails, the list is loaded again and the message says the bill is reversed', async ({ page }) => {
  await page.route('**/api/invoices/*/reverse', (route) => route.fulfill({ json: { message: 'Reversal saved', data: { id: 'rev-1' } } }));
  await page.route('**/api/invoices/reversals/rev-1/restock', (route) => route.fulfill({ status: 400, json: { message: 'The counter is closed' } }));
  await signIn(page, 'admin');
  await page.goto('/invoices');
  await row(page, 'E2E Buyer').getByRole('button', { name: 'Reverse' }).click();
  const reverse = page.getByRole('dialog', { name: 'Reverse this bill?' });
  await reverse.getByRole('textbox').fill('Wrong size');
  await reverse.getByRole('button', { name: 'Reverse bill' }).click();
  await page.waitForLoadState('networkidle');
  let reloads = 0;
  page.on('request', (r) => void (/\/api\/invoices\?/.test(r.url()) && (reloads += 1)));
  await page.getByRole('button', { name: 'Restock to counter' }).click();
  await expect(notice(page, 'error')).toContainText('The bill is reversed, but the piece is not back in stock');
  await expect(notice(page, 'error')).toContainText('The counter is closed');
  await expect(notice(page, 'success')).toHaveCount(0);
  await expect.poll(() => reloads).toBeGreaterThan(0);
});

test('the balance can be paid', async ({ page }) => {
  await signIn(page, 'manager');
  await page.goto('/invoices');
  const pay = row(page, 'E2E Buyer').getByRole('button', { name: 'Pay Balance (₹31,906)' });
  expect(await payBalance(page, () => pay.click(), '31906', 'CASH')).toContain('₹31,906');
  await expect(pay).toHaveCount(0);
  expect(await bill(page, buyer)).toMatchObject({ status: 'PAID', balanceDue: 0, totalAmount: 81906 });
});

test('a pending bill is cancelled only after a yes', async ({ page }) => {
  const pending = (b: any) => b.invoiceNumber === 'E2E-PENDING-1';
  await signIn(page, 'manager');
  await page.goto('/invoices');
  const cancel = () => row(page, 'E2E-PENDING-1').getByRole('button', { name: 'Cancel' }).click();

  // The reason is filled in already, so the cursor starts on "Keep bill": a scan or Enter cancels nothing
  await cancel();
  const ask = page.getByRole('dialog', { name: 'Cancel this pending bill?' });
  await expect(ask.getByRole('button', { name: 'Keep bill' })).toBeFocused();
  await page.keyboard.type('SARA-RG-001');
  await page.keyboard.press('Enter');
  await expect(ask).toBeHidden();

  await answer(page, cancel, { yes: false });
  await page.waitForTimeout(500);
  expect((await bill(page, pending)).status).toBe('PENDING');

  await message(page, () => answer(page, cancel, { yes: true }));
  expect((await bill(page, pending)).status).toBe('CANCELLED');
});
