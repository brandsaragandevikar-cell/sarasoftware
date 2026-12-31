import { api, expect, signIn, test } from './support/app';

const SCREENS: Record<string, string> = {
  '/': 'Sara Gandevikar Jewellery Overview',
  '/rates': 'Live',
  '/pricing-rules': 'Pricing Rules',
  '/categories': 'Categories',
  '/collections': 'Collections',
  '/recommendations': 'Recommendations Engine',
  '/branches': 'Showroom Branches',
  '/users': 'Users & Staff Access',
  '/customers': 'Customer',
  '/invoices': 'Jewellery Purchases & Invoices',
  '/purchase-inwards': 'Purchase',
  '/barcode-dept': 'Barcode',
  '/selling-counter': 'Selling Counter',
  '/stock-ledger': 'Stock',
  '/masters': 'Suppliers',
  '/schemes': 'Scheme',
  '/products': 'Products',
  '/products/bulk': 'Add Multiple Products',
  '/products/edit/:id': 'Edit Product',
  '/products/import': 'Excel',
  '/profile': 'Profile',
  '/settings': 'Billing Configuration',
  '/website': 'Website',
};

test.describe.configure({ mode: 'parallel' });

for (const [address, heading] of Object.entries(SCREENS)) {
  test(`${address} opens without an error`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (entry) => entry.type() === 'error' && errors.push(entry.text()));

    await signIn(page, 'admin');
    let path = address;
    if (address.includes(':id')) {
      const { data } = await api(page, '/admin/products?search=SARA-RG-001');
      path = address.replace(':id', data.data.find((p: any) => p.sku === 'SARA-RG-001').id);
    }
    await page.goto(path);
    await expect(page.locator('main').getByRole('heading', { name: heading }).first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(errors).toEqual([]);
  });
}
