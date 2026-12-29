import { expect, signIn, test } from './support/app';
import { notice } from './support/popups';

test.describe.configure({ mode: 'parallel' });

const PIECE = {
  id: 'piece-1', pieceCode: 'PC-1', barcode: 'BC-1', labelPrintCount: 1, purchaseInwardId: 'p', purchaseInwardLineId: 'l', itemName: 'Ring', purity: '22K',
  grossWeightGm: 10.2, netGoldWeightGm: 9.8, stoneWeightGm: 0, currentStatus: 'MAIN_BARCODE', isBlockedForDispatch: true, isCatalogReady: false,
};

test('a weight is corrected only with real numbers and a reason', async ({ page }) => {
  const sent: any[] = [];
  let answer = { status: 400, json: { message: 'Net weight is above gross weight' } };
  await page.route('**/api/barcode-dept/pieces', (route) => route.fulfill({ json: { data: [PIECE] } }));
  await page.route('**/api/barcode-dept/pieces/piece-1/correct-weight', async (route) => {
    sent.push(route.request().postDataJSON());
    await route.fulfill(answer);
  });
  await signIn(page, 'admin');
  await page.goto('/barcode-dept');
  await page.getByRole('button', { name: /Tagging & Labels/ }).click();
  await page.getByRole('button', { name: 'Fix Weight' }).click();

  const ask = page.getByRole('dialog', { name: 'Correct the weight' });
  await expect(ask.getByLabel('Verified Net Gold Weight (gm)')).toHaveValue('9.8');
  await expect(ask.getByLabel('Verified Gross Weight (gm)')).toHaveValue('10.2');
  await ask.getByLabel('Verified Net Gold Weight (gm)').fill('abc');
  await ask.getByRole('button', { name: 'Save weight' }).click();
  await expect(ask.getByRole('alert')).toHaveText(['Enter a weight of 0 or more', 'Please write a reason']);
  expect(sent).toEqual([]);

  // The server refuses: the window stays with what was typed
  await ask.getByLabel('Verified Net Gold Weight (gm)').fill('9.5');
  await ask.getByLabel('Verified Gross Weight (gm)').fill('10');
  await ask.getByLabel(/reason/).fill('Scale was wrong');
  await ask.getByRole('button', { name: 'Save weight' }).click();
  await expect(ask.getByRole('alert')).toHaveText('Net weight is above gross weight');
  await expect(ask.getByLabel('Verified Net Gold Weight (gm)')).toHaveValue('9.5');

  answer = { status: 200, json: { message: 'Weight corrected' } };
  await ask.getByRole('button', { name: 'Save weight' }).click();
  await expect(ask).toBeHidden();
  await expect(page.getByRole('listitem').filter({ hasText: 'Weight corrected' })).toBeVisible();
  const right = { corrected_net_weight_gm: 9.5, corrected_gross_weight_gm: 10, reason: 'Scale was wrong' };
  expect(sent).toEqual([right, right]);
});

test('a piece that is blocked because of its weight is shown as a problem', async ({ page }) => {
  let answer = { success: true, blockedForDispatch: true, message: 'Barcode BC-1 assigned, but piece is BLOCKED for dispatch due to weight mismatch' };
  await page.route('**/api/barcode-dept/pieces', (route) => route.fulfill({ json: { data: [PIECE] } }));
  await page.route('**/api/barcode-dept/pieces/piece-1/tag', (route) => route.fulfill({ json: answer }));
  await signIn(page, 'admin');
  await page.goto('/barcode-dept');
  await page.getByRole('button', { name: /Tagging & Labels/ }).click();
  const tag = async () => {
    await page.getByRole('button', { name: 'Verify' }).click();
    await page.getByRole('button', { name: /^Generate Barcode/ }).click();
  };
  await tag();
  await expect(notice(page, 'error')).toContainText('BLOCKED for dispatch');
  await expect(notice(page, 'success')).toHaveCount(0);

  answer = { success: true, blockedForDispatch: false, message: 'Barcode BC-1 tagged' };
  await tag();
  await expect(notice(page, 'success')).toContainText('Barcode BC-1 tagged');
});

test('a message never takes the cursor out of the scan box', async ({ page }) => {
  await page.route('**/api/selling-counters/stock*', (route) => route.fulfill({ json: { data: [{ ...PIECE, currentStatus: 'AVAILABLE' }] } }));
  await signIn(page, 'admin');
  await page.goto('/selling-counter');
  await page.getByRole('button', { name: /Handover to Cashier \(1 available\)/ }).click();
  const box = page.getByPlaceholder('Scan barcode to select piece...');
  await box.click();
  const scan = async (code: string) => {
    await page.keyboard.type(code);
    await page.keyboard.press('Enter');
  };
  await scan('bc-1');
  await expect(box).toHaveValue('');
  await scan('BC-1');
  await scan('BC-1');
  const twice = page.getByRole('listitem').filter({ hasText: 'Duplicate scan ignored: BC-1' });
  await expect(twice).toHaveCount(1); // the same message shows once
  await expect(box).toBeFocused();
  await expect(box).toHaveValue('');
  await scan('XX-9');
  await expect(page.getByRole('listitem').filter({ hasText: "Piece 'XX-9' is not Available" })).toBeVisible();
  await expect(box).toBeFocused();
  // The next scan replaces the wrong code
  await scan('BC-1');
  await expect(box).toHaveValue('');
});
