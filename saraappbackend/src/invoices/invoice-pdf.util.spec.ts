import { describe, expect, it } from 'vitest';
import { buildJewelleryInvoicePdf, type InvoicePdfInput } from './invoice-pdf.util';

const item = (itemName: string, material: string, purity: string): InvoicePdfInput['items'][number] => ({
  itemName, material, purity, barcode: 'SGJ-0001', grossWeightGm: 10, netWeightGm: 10, ratePerGm: 156,
  makingCharge: 100, stoneCharge: 0, discountAmount: 0, gstRate: 3, gstAmount: 50, lineTotal: 1710,
});

const render = (items: InvoicePdfInput['items']) =>
  buildJewelleryInvoicePdf({
    invoiceNumber: 'INV-1', purchasedAt: '2026-12-16T06:00:00Z', status: 'PAID', printCount: 1,
    branchName: 'Main', branchCode: 'M', customerName: 'Test', customerPhone: '-', subtotal: 1560,
    makingChargesTotal: 100, stoneChargesTotal: 0, discountAmount: 0, gstAmount: 50, roundingAmount: 0,
    schemeRedeemedAmount: 0, totalAmount: 1710, amountPaid: 1710, balanceDue: 0, totalGoldWeightGm: 0,
    items, payments: [],
  }).toString('utf8');

describe('invoice PDF purity', () => {
  it('prints silver by name, without 92.5, 925 or 999', () => {
    const pdf = render([item('Payal', 'SILVER', '92.5'), item('Kada', 'Silver', '925'), item('Coin', 'SILVER', '999')]);
    const rows = [...pdf.matchAll(/\(((?:Payal|Kada|Coin) .*?)\) Tj/g)].map((m) => m[1]);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('Silver Ornaments');
    expect(rows[1]).toContain('Silver Ornaments');
    expect(rows[2]).toContain('Silver Bar');
    expect(rows.join()).not.toMatch(/92\.5|925|999/);
  });

  it('keeps other purities and lines the columns up with the heading', () => {
    const pdf = render([item('Ring', 'GOLD', '22K')]);
    const row = pdf.match(/\((Ring .*?)\) Tj/)![1];
    const head = pdf.match(/\((Item .*?)\) Tj/)![1];
    expect(row.indexOf('22K')).toBe(head.indexOf('Purity'));
    expect(row.indexOf('10.000')).toBe(head.indexOf('Net['.replace('[', '\\(')));
  });
});
