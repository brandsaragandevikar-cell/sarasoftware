/**
 * The blog on a real, empty PostgreSQL database (all migrations applied):
 *   set TEST_DATABASE_URL to a database whose name contains "test", then run: npx vitest run src/website/website-blog-db.spec.ts
 * It writes and deletes data, so it refuses any other database.
 */
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebsiteContentService } from './website-content.service';

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('blog on a real database', () => {
  let prisma: PrismaClient;
  let service: WebsiteContentService;

  beforeAll(() => {
    if (!/test/i.test(new URL(url!).pathname)) throw new Error('TEST_DATABASE_URL must name a test database');
    prisma = new PrismaClient({ datasourceUrl: url });
    service = new WebsiteContentService(prisma as never, { refresh: vi.fn() } as never);
  });
  afterAll(() => prisma?.$disconnect());
  beforeEach(async () => {
    await prisma.websiteBlogPost.deleteMany();
    await prisma.websiteBlogCategory.deleteMany();
  });

  const article = (title: string, more: object = {}) =>
    service.create('blog', { title, content: `<p>${title}</p>`, content_format: 'RICH', status: 'ACTIVE', published_at: '2026-01-05', ...more }) as Promise<any>;
  const category = (name: string, more: object = {}) => service.create('blog-categories', { name, ...more }) as Promise<any>;

  it('puts articles into categories; the website sees only categories with a live article', async () => {
    const [silver, gold] = [await category('Silver', { sort_order: 2 }), await category('Gold & more', { sort_order: 1 })];
    await category('Empty');
    await article('One', { category_ids: [silver.id, gold.id] });
    await article('Two', { category_ids: [silver.id] });
    await article('Draft', { category_ids: [gold.id], status: 'DRAFT' });

    expect(await service.publicBlogCategories()).toEqual([
      { name: 'Gold & more', slug: 'gold-and-more', description: null, articles: 1 },
      { name: 'Silver', slug: 'silver', description: null, articles: 2 },
    ]);
    const inGold = await service.publicBlog({ category: 'gold-and-more' });
    expect(inGold.items.map((p) => p.title)).toEqual(['One']);
    expect(inGold.items[0].categories).toEqual([{ name: 'Gold & more', slug: 'gold-and-more' }, { name: 'Silver', slug: 'silver' }]);
    const list = (await service.list('blog-categories')) as any[];
    expect(list.map((c) => [c.name, c._count.posts])).toEqual([['Empty', 0], ['Gold & more', 2], ['Silver', 2]]);
  });

  it('deleting a category keeps its articles', async () => {
    const silver = await category('Silver');
    const post = await article('One', { category_ids: [silver.id] });
    await service.remove('blog-categories', silver.id);
    expect(await service.findOne('blog', post.id)).toMatchObject({ title: 'One', categories: [] });
  });

  it('changes the categories of an article and refuses one that is gone', async () => {
    const [a, b] = [await category('A'), await category('B')];
    const post = await article('One', { category_ids: [a.id] });
    const saved = (await service.update('blog', post.id, { category_ids: [b.id] })) as any;
    expect(saved.categories.map((c: any) => c.name)).toEqual(['B']);
    await service.remove('blog-categories', a.id);
    await expect(service.update('blog', post.id, { category_ids: [a.id] })).rejects.toThrow(/categories does not exist/);
    await expect(article('Two', { category_ids: [a.id] })).rejects.toThrow(/categories does not exist/);
  });

  it('refuses a second category with the same name or address, in clear words', async () => {
    await category('Silver', { slug: 'silver-jewellery' });
    await expect(category('Silver', { slug: 'other' })).rejects.toThrow(/category with this name already exists/);
    await expect(category('Other', { slug: 'silver-jewellery' })).rejects.toThrow(/category with this slug already exists/);
  });

  it('finds an article by its earlier addresses, only while it is live', async () => {
    const post = await article('Gold prices', { old_addresses: ['/blogs/Gold_and_Silver_Prices', '/blogs?journal_blog_post_id=54'] });
    expect(await service.articleOfOldAddress('/blogs/Gold_and_Silver_Prices')).toEqual({ slug: 'gold-prices' });
    expect(await service.articleOfOldAddress('/blogs?journal_blog_post_id=54')).toEqual({ slug: 'gold-prices' });
    await service.update('blog', post.id, { slug: 'prices' });
    expect(await service.articleOfOldAddress('/blog/gold-prices')).toEqual({ slug: 'prices' });
    await service.update('blog', post.id, { status: 'INACTIVE' });
    await expect(service.articleOfOldAddress('/blog/gold-prices')).rejects.toThrow('Article not found');
  });

  it('shows an article from midnight in India on its day', async () => {
    await article('New Year', { published_at: '2027-01-01' });
    const at = (time: string) => service.publicBlog({}, new Date(time)).then((r) => r.items.length);
    expect(await at('2026-12-31T23:59:00+05:30')).toBe(0);
    expect(await at('2027-01-01T00:00:00+05:30')).toBe(1);
  });

  it('the short list has no long texts', async () => {
    await article('One', { content_css: '.a{color:red}' });
    const [row] = await service.list('blog', true);
    expect(row).toMatchObject({ title: 'One', categories: [] });
    expect(row).not.toHaveProperty('content');
    expect((await service.list('blog'))[0]).toHaveProperty('content');
  });
});
