import { describe, expect, it, vi } from 'vitest';
import { patchData, storePhotoLinks, wholeProductData, type OldProduct } from './edit-write.util';
import type { ProductPatch } from './edit-plan.util';

const old = { id: 'p1', metadata: { HUID: 'A' }, attributes: null, branches: [], images: [{ id: 'i1', image_url: '/uploads/old.jpg' }], components: [], recommendations: [] } as unknown as OldProduct;
const patch = (extra: Partial<ProductPatch> = {}): ProductPatch => ({ fields: {}, metadata: {}, removeMetadata: [], attributes: {}, ...extra });

describe('patchData', () => {
  it('replaces the photos, the main one first', () => {
    expect(patchData(old, patch({ images: ['/uploads/b.jpg', '/uploads/a.jpg'] })).images).toEqual({
      deleteMany: {},
      create: [
        { image_url: '/uploads/b.jpg', is_primary: true, sort_order: 0 },
        { image_url: '/uploads/a.jpg', is_primary: false, sort_order: 1 },
      ],
    });
  });

  it('leaves the photos and recommended products alone when the patch has none', () => {
    const data = patchData(old, patch({ fields: { brand: 'SARA' } }));
    expect([data.images, data.recommendations, data.brand]).toEqual([undefined, undefined, 'SARA']);
  });

  it('replaces the recommended products in their order', () => {
    expect(patchData(old, patch({ recommendedIds: ['p7', 'p9'] })).recommendations).toEqual({
      deleteMany: {},
      create: [{ recommended_product_id: 'p7', sort_order: 0 }, { recommended_product_id: 'p9', sort_order: 1 }],
    });
  });

  it('sets and removes tag details in the metadata', () => {
    expect(patchData(old, patch({ metadata: { Item: 'RING' }, removeMetadata: ['HUID'] })).metadata).toEqual({ Item: 'RING' });
  });
});

describe('wholeProductData', () => {
  it('gives a product that comes back its photos and recommended products from the Excel', () => {
    const data = wholeProductData(old, { fields: { name: 'Ring' }, metadata: {}, images: ['/uploads/n.jpg'], recommendedIds: ['p7'] }, true);
    expect(data.images).toEqual({ deleteMany: {}, create: [{ image_url: '/uploads/n.jpg', is_primary: true, sort_order: 0 }] });
    expect(data.recommendations).toEqual({ deleteMany: {}, create: [{ recommended_product_id: 'p7', sort_order: 0 }] });
  });
});

describe('storePhotoLinks', () => {
  const rows = () => [
    { sku: 'A-1', patch: patch({ images: ['https://shop.test/a.jpg', '/uploads/keep.jpg'], fields: { system_photos: ['https://shop.test/a.jpg'] } }) },
    { sku: 'NEW-1', product: { fields: { system_photos: [] }, metadata: {}, images: ['https://shop.test/b.jpg'] } },
  ];

  it('stores every new web link once and saves our own links instead', async () => {
    const save = vi.fn(async (link: string) => `/uploads/products/${link.split('/').pop()}`);
    const list = rows();
    await storePhotoLinks(list, save);
    expect(save.mock.calls.map(([link]) => link)).toEqual(['https://shop.test/a.jpg', 'https://shop.test/b.jpg']);
    expect(list[0].patch!.images).toEqual(['/uploads/products/a.jpg', '/uploads/keep.jpg']);
    expect(list[0].patch!.fields.system_photos).toEqual(['/uploads/products/a.jpg']);
    expect(list[1].product!.images).toEqual(['/uploads/products/b.jpg']);
  });

  it('stops before anything is saved when a link cannot be stored, and names the Tag No', async () => {
    await expect(storePhotoLinks(rows(), async () => Promise.reject(new Error('it timed out')))).rejects.toThrow('A-1: the photo https://shop.test/a.jpg could not be saved (it timed out)');
  });
});
