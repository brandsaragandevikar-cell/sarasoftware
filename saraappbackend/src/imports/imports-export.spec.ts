import * as xlsx from 'xlsx';
import { describe, expect, it, vi } from 'vitest';
import { ImportsService } from './imports.service';

const metal = { component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 4.8, weight_unit: 'GM', rate_source: 'GOLD_22K', labour_type: 'PERCENT', percentage_charge: 12 };
const product = (id: string, sku: string, components: unknown[]) => ({
  id, sku, name: `Item ${sku}`, slug: sku.toLowerCase(), description: null, short_description: null, status: 'ACTIVE', is_featured: false, brand: null, keywords: [],
  category_id: null, collection_id: null, product_type: 'JEWELLERY', on_website_app: false, sold_out_display: null, system_photos: [], gross_weight: 5.5, net_weight: 4.8,
  metadata: { HUID: `H-${sku}` }, attributes: null, updated_at: new Date('2026-12-20T10:00:00Z'), components, collection: null, category: null, branches: [], images: [],
  recommendations: [], jewelleryPieces: [], _count: { invoiceItems: 0, jewelleryPieces: 0 },
});
const products = [
  product('p1', 'A-1', [metal, { component_type: 'STONE', weight: 0.7, weight_unit: 'GM', fixed_charge: 5000, metadata: { label: 'SPRING', less: true, n: 1 } }]),
  product('p2', 'B-2', [metal]),
];
const prisma = {
  category: { findMany: vi.fn().mockResolvedValue([]) },
  collection: { findMany: vi.fn().mockResolvedValue([]) },
  branch: { findMany: vi.fn().mockResolvedValue([{ id: 'b1', code: 'GOLD', name: 'Gold Section' }]) },
  product: { findMany: vi.fn((args: { include?: unknown }) => Promise.resolve(args.include ? products : products.map(({ id, sku, slug }) => ({ id, sku, slug, category_id: null, is_deleted: false })))) },
};
const breakup = { gold: 54624, diamond: 0, making: 6555, stone: 5000, other: 0, subtotal: 66179, discount: 0, gst: 1985, total: 68164 };
const pricing = {
  assertRatesSet: vi.fn().mockResolvedValue(undefined),
  enrichProductsWithPricing: vi.fn((list: Array<{ id: string }>) => Promise.resolve(list.map((p) => ({ ...p, price: 68164, metal_rate: 11380, price_breakup: breakup })))),
};

describe('ImportsService.exportAll', () => {
  const service = new ImportsService(prisma as never, {} as never, pricing as never);
  const read = (buffer: Buffer) => {
    const book = xlsx.read(buffer, { type: 'buffer' });
    return { book, products: xlsx.utils.sheet_to_json<Record<string, unknown>>(book.Sheets.Products), subItems: xlsx.utils.sheet_to_json<Record<string, unknown>>(book.Sheets['Sub-items']) };
  };

  it('downloads only the chosen products, with their price and sub-items', async () => {
    const { products: lines, subItems } = read(await service.exportAll(['p1']));
    expect(lines.map((l) => [l['Tag No / SKU'], l.HUID, l['Rate / g'], l['Labour Amt'], l['Total + GST'], l['Product ID']])).toEqual([['A-1', 'H-A-1', 11380, 6555, 68164, 'p1']]);
    expect(subItems.map((s) => [s['Tag No / SKU'], s['Item Name'], s.Weight])).toEqual([['A-1', 'SPRING', 0.7]]);
  });

  it('downloads every product when none are chosen', async () => {
    const { book, products: lines } = read(await service.exportAll());
    expect(lines.map((l) => l['Tag No / SKU'])).toEqual(['A-1', 'B-2']);
    expect(book.SheetNames).toEqual(['Products', 'Sub-items', 'How to fill', 'Allowed values']);
  });
});
