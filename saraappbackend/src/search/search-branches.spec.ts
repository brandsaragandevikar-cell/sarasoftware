import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { SearchService } from './search.service';
import type { SearchIndexService } from './search-index.service';
import type { SearchProductsQueryDto } from './dto/search-query.dto';
import { catalogue } from '../../test/search-fixtures';

const branches = [
  { id: 'b-gold', code: 'DAN', name: 'Gold Section' },
  { id: 'b-race', code: 'ALK', name: 'Race Course' },
  { id: 'b-wag', code: 'WAG', name: 'Waghodia Road' },
];
const list = (rows: unknown[]) => ({ findMany: () => Promise.resolve(rows) });
const documents = catalogue();
const service = new SearchService(
  { category: list([]), collection: list([]), branch: list(branches) } as unknown as PrismaService,
  { engine: null, ready: false, documents: () => Promise.resolve(documents) } as unknown as SearchIndexService,
);
const search = (over: Partial<SearchProductsQueryDto> = {}) => service.searchProducts({ page: 1, pageSize: 24, ...over });

describe('products by branch and weight', () => {
  it('counts the products in stock at each branch and leaves out a branch without any', async () => {
    expect((await search()).branches).toEqual([
      { value: 'DAN', label: 'Gold Section', count: 2 },
      { value: 'ALK', label: 'Race Course', count: 1 },
    ]);
  });

  it('keeps the branches out of the facets, which an older website reads', async () => {
    const { facets } = await search();
    expect(facets.map((f) => f.key)).toEqual(['metal', 'purity', 'brand', 'availability']);
  });

  it('finds a branch by its code in any spelling, or by its id', async () => {
    for (const branch of ['ALK', 'alk', 'b-race']) {
      expect((await search({ branch: [branch] })).items.map((i) => i.sku)).toEqual(['RING-DIA-14']);
    }
  });

  it('still names a chosen branch that has no products', async () => {
    const { total, branches: counts } = await search({ branch: ['wag'] });
    expect(total).toBe(0);
    expect(counts).toContainEqual({ value: 'WAG', label: 'Waghodia Road', count: 0 });
  });

  it('refuses a lowest weight above the highest one', async () => {
    await expect(search({ minWeight: 20, maxWeight: 10 })).rejects.toThrow('minWeight cannot be higher than maxWeight');
    expect((await search({ minWeight: 10, maxWeight: 50 })).items.map((i) => i.sku)).toEqual(['BANGLE-22K-B']);
    expect((await search()).weight).toEqual({ min: 4, max: 48.5 });
  });

  it('refuses a branch that does not exist', async () => {
    await expect(search({ branch: ['nowhere'] })).rejects.toThrow(BadRequestException);
  });
});
