import type { Page } from '@playwright/test';

const DAY = 86_400_000;
const MONTHS = ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March'];
const AMOUNTS = [310000, 425500, 298000, 512000, 604250, 388000, 1128550, 742000, 455000, 0, 0, 0];
/** A name with HTML in it: the charts must show it as plain text */
export const HTML_NAME = '<img src=x onerror="document.title=1">';

/** Answers of the server with fixed figures, so that the charts always show the same. */
export async function fixedChartData(page: Page): Promise<void> {
  await page.route('**/api/admin/rates/history', (route) =>
    route.fulfill({
      json: {
        data: [80, 61, 40, 22, 9, 2].flatMap((days, i) =>
          (['24K', '22K'] as const).map((purity) => ({
            new_rate: (purity === '24K' ? 128000 : 117400) + i * 1500 - (i === 3 ? 4000 : 0),
            created_at: new Date(Date.now() - days * DAY).toISOString(),
            rate: { material: 'GOLD', purity },
          })),
        ),
      },
    }),
  );
  await page.route('**/api/staff/manager/reports*', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    const report = json.data ?? json;
    report.monthlyCollection = MONTHS.map((month, i) => ({ month, monthIndex: i, totalAmountINR: AMOUNTS[i], totalGoldWeightGm: 0, receiptCount: Math.ceil(AMOUNTS[i] / 50000) }));
    const branch = { city: '', totalSchemes: 0, selfEnrollmentSchemes: 0, salesAssistedSchemes: 0, totalGoldWeightGm: 0, totalReceipts: 0 };
    report.branchPerformance = [
      { ...report.branchPerformance?.[0], ...branch, branchId: 'b1', branchCode: 'B1', branchName: 'Small Branch', totalCollectionINR: 250000 },
      { ...report.branchPerformance?.[0], ...branch, branchId: 'b2', branchCode: 'B2', branchName: 'Main Showroom, Laxmi Road', totalCollectionINR: 12500000 },
      { ...report.branchPerformance?.[0], ...branch, branchId: 'b3', branchCode: 'B3', branchName: HTML_NAME, totalCollectionINR: 1000000 },
    ];
    await route.fulfill({ response, json });
  });
}
