import type { Dialog, Page } from '@playwright/test';

// A screen asks and tells either with a browser pop-up (before Stage 1) or with the question window and notices of the CMS.
// The tests are the same for both.

/**
 * Does the action, then waits for what comes first: `take` returns true for a browser pop-up, or `selector` appears.
 * Tells which one it was.
 */
async function after(page: Page, action: () => Promise<unknown>, take: (popup: Dialog) => Promise<boolean>, selector: string): Promise<'popup' | 'cms'> {
  let listener!: (popup: Dialog) => void;
  const popup = new Promise<'popup'>((resolve, reject) => {
    listener = (p) => void take(p).then((done) => done && resolve('popup'), reject);
  });
  page.on('dialog', listener);
  try {
    await action();
    return await Promise.race([popup, page.locator(selector).first().waitFor().then(() => 'cms' as const)]);
  } finally {
    page.off('dialog', listener);
  }
}

/** Does the action, answers the question it asks, and returns the text of the question. */
export async function answer(page: Page, action: () => Promise<void>, reply: { yes: boolean; text?: string }): Promise<string> {
  let question = '';
  const kind = await after(
    page,
    action,
    async (popup) => {
      if (popup.type() === 'alert') return false;
      question = popup.message();
      if (reply.yes) await popup.accept(reply.text ?? popup.defaultValue());
      else await popup.dismiss();
      return true;
    },
    'dialog[open]',
  );
  if (kind === 'cms') {
    const dialog = page.locator('dialog[open]');
    question = await dialog.innerText();
    if (reply.text !== undefined) await dialog.getByRole('textbox').fill(reply.text);
    const buttons = dialog.locator('form button');
    await (reply.yes ? buttons.last() : buttons.first()).click();
  }
  return question;
}

/** Does the action and returns the message that follows. */
export async function message(page: Page, action: () => Promise<unknown>): Promise<string> {
  let text = '';
  const notices = page.locator('[data-sonner-toast]');
  // Messages of earlier steps are closed first, so the next one is the new one
  while ((await notices.count()) > 0) {
    await notices.first().getByRole('button', { name: 'Close message' }).click({ timeout: 1000 }).catch(() => undefined);
  }
  const kind = await after(
    page,
    action,
    async (popup) => {
      if (popup.type() !== 'alert') return false;
      text = popup.message();
      await popup.accept();
      return true;
    },
    '[data-sonner-toast]',
  );
  return kind === 'cms' ? notices.first().locator('[data-title]').innerText() : text;
}

/** Does the action, fills in the balance payment, and returns the message that follows. */
export function payBalance(page: Page, action: () => Promise<void>, amount: string, mode: string): Promise<string> {
  const answers = [amount, mode];
  return message(page, () =>
    after(
      page,
      action,
      async (popup) => {
        if (popup.type() !== 'prompt') return false;
        await popup.accept(answers.shift());
        return answers.length === 0;
      },
      'dialog[open]',
    ),
  );
}
