import { BadRequestException, ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProductsService, withTagDetails } from './products.service';
import type { CreateProductDto } from './dto/create-product.dto';

const item = (sku: string, extra: Partial<CreateProductDto> = {}): CreateProductDto => ({
  sku,
  name: 'CHAIN-18CT DELICA',
  gross_weight: 6.22,
  net_weight: 6.16,
  components: [{ component_type: 'METAL', material: 'GOLD', purity: '18K', weight: 6.16, labour_type: 'PERCENT', percentage_charge: 21 }],
  ...extra,
});

describe('createMany (Add Multiple Products)', () => {
  const create = vi.fn();
  const findMany = vi.fn();
  const assertRatesSet = vi.fn();
  let service: ProductsService;

  beforeEach(() => {
    vi.resetAllMocks();
    findMany.mockResolvedValue([]);
    create.mockImplementation(async ({ data }: { data: { sku: string; name: string } }) => ({ id: `id-${data.sku}`, sku: data.sku, name: data.name }));
    const prisma = { product: { findMany }, $transaction: (run: (tx: unknown) => unknown) => Promise.resolve(run({ product: { create } })) };
    service = new ProductsService(prisma as never, { assertRatesSet, invalidateCache: vi.fn() } as never, {} as never);
  });

  const rowsOf = async (dtos: CreateProductDto[]) => {
    const error = await service.createMany(dtos).then(() => null, (e: BadRequestException) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect(create).not.toHaveBeenCalled();
    return (error!.getResponse() as { rows: Array<{ index: number; message: string }> }).rows;
  };

  it('saves every row, each with its own web address even when the names are the same', async () => {
    const result = await service.createMany([item('GC18-512', { tag_details: { huid: 'HN143I', size: '22E', counter: '' } }), item(' GC18-513 ')]);

    expect(result.count).toBe(2);
    const [first, second] = create.mock.calls.map(([args]) => args.data);
    expect(first).toMatchObject({ sku: 'GC18-512', slug: 'chain-18ct-delica', metadata: { HUID: 'HN143I', Size: '22E' } });
    expect(first.metadata).not.toHaveProperty('Cntr Name');
    expect(first.components.create[0]).toMatchObject({ labour_type: 'PERCENT', percentage_charge: 21, labour_amount: null });
    expect(second).toMatchObject({ sku: 'GC18-513', slug: 'chain-18ct-delica-gc18-513' });
  });

  it('saves the other details of the product form for each row', async () => {
    const details = {
      product_type: 'COIN',
      brand: 'SARA',
      keywords: ['temple'],
      short_description: 'A gold coin',
      sold_out_display: 'HIDE' as const,
      is_featured: true,
      collection_id: 'col-1',
      images: [{ image_url: '/uploads/products/a.jpg', is_primary: true }],
      system_photos: ['/uploads/products/counter.jpg'],
    };
    await service.createMany([item('A', details), item('B')]);
    const [first, second] = create.mock.calls.map(([args]) => args.data);
    const { images, ...columns } = details;
    expect(first).toMatchObject({ ...columns, images: { create: images } });
    expect(second.brand).toBeUndefined();
  });

  it('saves nothing when a tag number is used twice or already exists', async () => {
    findMany.mockResolvedValueOnce([{ sku: 'GC18-600', is_deleted: false }]);
    const rows = await rowsOf([item('GC18-512'), item('gc18-512'), item('gc18-600')]);
    expect(rows).toEqual([
      { index: 1, message: "Tag No 'gc18-512' is also in row 1" },
      { index: 2, message: "Tag No 'gc18-600' already exists" },
    ]);
  });

  it('names the row whose metal has no Live Rate, or whose net weight is too high', async () => {
    assertRatesSet.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new BadRequestException('Set the price first'));
    const rows = await rowsOf([item('A', { net_weight: 7 }), item('B')]);
    expect(rows).toEqual([
      { index: 0, message: 'Net weight is more than the gross weight' },
      { index: 1, message: 'Set the price first' },
    ]);
  });

  it('asks to save again when someone else took the tag number at the same moment', async () => {
    create.mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' }));
    await expect(service.createMany([item('GC18-512')])).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('withTagDetails', () => {
  it('keeps imported columns, changes what is sent and removes what is emptied', () => {
    expect(withTagDetails({ HUID: 'OLD', Size: '12', 'Labour Amt': 500 }, { huid: 'NEW', size: '' })).toEqual({ HUID: 'NEW', 'Labour Amt': 500 });
  });
});
