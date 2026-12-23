import { describe, expect, it } from 'vitest';
import { ProductsController } from './products.controller';

describe('ProductsController.findOne', () => {
  it('also gives the metal and purity as the website sees them, for the Edit screen', async () => {
    const product = { id: 'p1', sku: 'A-1', name: 'Silver Payal', metadata: { Metal: 'Silver', Purity: '925' }, components: [] };
    const controller = new ProductsController({ findOne: async () => product } as never);
    const found = (await controller.findOne('p1')) as unknown as typeof product & { facts?: { materials: string[]; purity: string | null } };
    expect(found.facts?.materials).toEqual(['SILVER']);
    expect(found.facts?.purity).toBe('92.5');
  });
});
