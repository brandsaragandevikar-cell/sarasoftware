import type { Dialog, Page } from '@playwright/test';

/** Answers the browser pop-ups that `action` opens, as long as `take` knows them. Resolves when `take` returns true. */
async function duringPopups(page: Page, action: () => Promise<void>, take: (popup: Dialog) => Promise<boolean>): Promise<void> {
  let listener!: (popup: Dialog) => void;
  const finished = new Promise<void>((resolve, reject) => {
    listener = (popup) => void take(popup).then((done) => done && resolve(), reject);
  });
  page.on('dialog', listener);
  try {
    await action();
    await finished;
  } finally {
    page.off('dialog', listener);
  }
}

/** Does the action, answers the question it asks, and returns the text of the question. */
export async function answer(page: Page, action: () => Promise<void>, reply: { yes: boolean; text?: string }): Promise<string> {
  let question = '';
  await duringPopups(page, action, async (popup) => {
    if (popup.type() === 'alert') return false;
    question = popup.message();
    if (reply.yes) await popup.accept(reply.text ?? popup.defaultValue());
    else await popup.dismiss();
    return true;
  });
  return question;
}

/** Does the action and returns the message that follows. */
export async function message(page: Page, action: () => Promise<unknown>): Promise<string> {
  let text = '';
  await duringPopups(page, async () => void (await action()), async (popup) => {
    if (popup.type() !== 'alert') return false;
    text = popup.message();
    await popup.accept();
    return true;
  });
  return text;
}

/** Does the action, fills in the balance payment, and returns the message that follows. */
export function payBalance(page: Page, action: () => Promise<void>, amount: string, mode: string): Promise<string> {
  const answers = [amount, mode];
  return message(page, () =>
    duringPopups(page, action, async (popup) => {
      if (popup.type() !== 'prompt') return false;
      await popup.accept(answers.shift());
      return answers.length === 0;
    }),
  );
}
