import type { Page } from '@playwright/test';

// The question window and the notices of the CMS

/** Does the action, answers the question it asks, and returns the text of the question. */
export async function answer(page: Page, action: () => Promise<void>, reply: { yes: boolean; text?: string }): Promise<string> {
  await action();
  const dialog = page.locator('dialog[open]');
  const question = await dialog.innerText();
  if (reply.text !== undefined) await dialog.getByRole('textbox').fill(reply.text);
  const buttons = dialog.locator('form button');
  await (reply.yes ? buttons.last() : buttons.first()).click();
  return question;
}

/** The messages of one kind: green goes away by itself, an error stays. */
export const notice = (page: Page, kind: 'success' | 'warning' | 'error') => page.locator(`[data-sonner-toast][data-type="${kind}"]`);

/** Does the action and returns the message that follows. */
export async function message(page: Page, action: () => Promise<unknown>): Promise<string> {
  const notices = page.locator('[data-sonner-toast]');
  // Messages of earlier steps are closed first, so the next one is the new one
  while ((await notices.count()) > 0) {
    await notices.first().getByRole('button', { name: 'Close message' }).click({ timeout: 1000 }).catch(() => undefined);
  }
  await action();
  return notices.first().locator('[data-title]').innerText();
}

/** Does the action, fills in the balance payment, and returns the message that follows. */
export function payBalance(page: Page, action: () => Promise<void>, amount: string, mode: string): Promise<string> {
  return message(page, async () => {
    await action();
    const pay = page.getByRole('dialog', { name: 'Balance payment' });
    await pay.getByLabel('Amount').fill(amount);
    await pay.getByLabel('Payment mode').selectOption(mode);
    await pay.getByRole('button', { name: 'Save payment' }).click();
  });
}
