import type { Locator, Page } from '@playwright/test';
import { expect, signIn, test } from './support/app';
import { fixedChartData, HTML_NAME } from './support/chart-data';

test.describe.configure({ mode: 'parallel' });

const chart = (page: Page, name: string) => page.getByRole('region', { name });

/** The place of the drawing; a small sign in the legend can be an svg too. */
const drawing = async (area: Locator) => {
  const boxes = await area.locator('svg').evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map(({ x, y, width, height }) => ({ x, y, width, height })));
  return boxes.sort((a, b) => b.width - a.width)[0];
};

/** Moves the mouse to a place in the drawing, given as parts of its width and height. */
async function pointAt(page: Page, area: Locator, x: number, y: number) {
  await area.scrollIntoViewIfNeeded();
  const box = await drawing(area);
  await page.mouse.move(box.x + box.width * x - 4, box.y + box.height * y);
  await page.mouse.move(box.x + box.width * x, box.y + box.height * y);
}

test('the Dashboard shows the products of each category and the gold rate', async ({ page }) => {
  await fixedChartData(page);
  await signIn(page, 'admin');
  const products = chart(page, 'Products by category');
  await expect(products.getByText('Rings', { exact: true })).toBeVisible();
  await pointAt(page, products, 0.5, 0.05);
  await expect(products.getByText('Products', { exact: true })).toBeVisible();

  const gold = chart(page, 'Gold rate trend');
  await expect(gold.getByText('Gold 24K')).toBeVisible();
  await expect(gold.getByText('Gold 22K')).toBeVisible();
  await expect(gold.getByText('₹1.3 L', { exact: true })).toBeVisible();
  await pointAt(page, gold, 0.97, 0.5); // today, at the right end
  await expect(gold.getByText('₹1,35,500')).toBeVisible();
  await expect(gold.getByText('₹1,24,900')).toBeVisible();
});

test('the scheme report shows the collection of each month and branch', async ({ page }) => {
  await fixedChartData(page);
  await signIn(page, 'admin');
  await page.goto('/schemes');
  const months = chart(page, 'Scheme collection by month');
  for (const name of ['Apr', 'Oct', 'Mar']) await expect(months.getByText(name, { exact: true })).toBeVisible();
  const box = await drawing(months);
  await pointAt(page, months, (72 + ((box.width - 80) * 6.5) / 12) / box.width, 0.5); // October is the 7th of 12
  await expect(months.getByText('₹11,28,550 (23 receipts)')).toBeVisible();

  const branches = chart(page, 'Scheme collection by branch');
  await expect(branches.getByText('₹1.25 Cr', { exact: true })).toBeVisible();
  await expect(branches.getByText('₹2.5 L', { exact: true })).toBeVisible();
  const top = async (text: string) => (await branches.getByText(text).first().boundingBox())!.y;
  expect(await top('₹1.25 Cr')).toBeLessThan(await top('₹2.5 L')); // the largest at the top

  // A name with HTML in it stays text, also in the box at the mouse
  await pointAt(page, branches, 0.5, 0.5);
  await expect(branches.getByText('Collected', { exact: true })).toBeVisible();
  await expect(branches.getByText(HTML_NAME)).toHaveCount(2); // at the bar and in the box at the mouse
  await expect(branches.locator('img')).toHaveCount(0);
});

test('a chart follows the colours and the width of the screen', async ({ page }) => {
  await fixedChartData(page);
  await signIn(page, 'admin');
  const rings = chart(page, 'Products by category').getByText('Rings', { exact: true });
  const colour = () => rings.evaluate((e) => getComputedStyle(e).fill);
  await expect(rings).toBeVisible();
  const light = await colour();
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  expect(await colour()).not.toBe(light);

  const width = async () => (await drawing(chart(page, 'Gold rate trend'))).width;
  const before = await width();
  await page.getByRole('button', { name: 'Make menu small' }).click();
  await expect.poll(width).toBeGreaterThan(before + 50);
});

test('screen readers hear what a chart shows', async ({ page }) => {
  await fixedChartData(page);
  await signIn(page, 'admin');
  await expect(chart(page, 'Products by category').getByRole('img', { name: /Rings: \d+/ })).toBeVisible();
  await expect(chart(page, 'Gold rate trend').getByRole('img', { name: /Gold 24K: ₹1,35,500.*Gold 22K: ₹1,24,900/ })).toBeVisible();
  await page.goto('/schemes');
  await expect(chart(page, 'Scheme collection by month').getByRole('img', { name: /April: ₹3,10,000/ })).toBeVisible();
  await expect(chart(page, 'Scheme collection by branch').getByRole('img', { name: /Small Branch: ₹2,50,000/ })).toBeVisible();
});

test('no text of a chart is cut off or lies over another', async ({ page }) => {
  await fixedChartData(page);
  await signIn(page, 'admin');
  await page.getByRole('button', { name: 'Make menu small' }).click(); // the wide menu leaves no room for a chart on a phone
  for (const [path, names] of [['/', ['Gold rate trend', 'Products by category']], ['/schemes', ['Scheme collection by month', 'Scheme collection by branch']]] as const) {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      for (const name of names) {
        const area = chart(page, name);
        await expect(area.locator('svg text').first()).toBeVisible();
        await page.waitForTimeout(300); // after a change of the width
        const wrong = await area.locator('svg').first().evaluate((svg) => {
          const frame = svg.getBoundingClientRect();
          const texts = [...svg.querySelectorAll('text')].map((e) => ({ text: e.textContent, box: e.getBoundingClientRect() }));
          const cut = texts.filter(({ box }) => box.left < frame.left - 1 || box.right > frame.right + 1 || box.bottom > frame.bottom + 1);
          const over = texts.filter((a, i) => texts.some((b, j) => j > i && a.box.left < b.box.right && b.box.left < a.box.right && a.box.top + 2 < b.box.bottom && b.box.top + 2 < a.box.bottom));
          return [...cut.map((t) => `cut off: ${t.text}`), ...over.map((t) => `lies over another: ${t.text}`)];
        });
        expect(wrong, `${name}, ${width} wide`).toEqual([]);
      }
    }
  }
});
