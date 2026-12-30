import { describe, expect, it } from 'vitest';
import { storeArticles } from './store.mjs';

const article = (slug: string, more = {}) => ({
  title: slug, slug, content: '<p>Text</p><img src="photo:one.webp" alt="Ring">', categories: ['gold'], old_addresses: [`/blogs/${slug}`],
  cover_image: 'photo:card.webp', banner_image: 'photo:banner.webp', status: 'DRAFT', ...more,
});

function fakeServer(blog: any[] = [], categories: any[] = []) {
  const rows: Record<string, any[]> = { blog, 'blog-categories': categories };
  const uploads: string[] = [];
  return {
    rows,
    uploads,
    content: {
      list: (resource: string) => Promise.resolve([...rows[resource]]),
      create: (resource: string, body: any): Promise<any> => {
        rows[resource].push({ id: `id-${body.slug}`, ...body });
        return Promise.resolve({ id: `id-${body.slug}`, removed: [] });
      },
    },
    media: {
      saveImage: (file: any) => {
        uploads.push(file.originalname);
        return Promise.resolve({ url: `/uploads/website/${file.originalname}`, width: 1600, height: 1600 });
      },
    },
  };
}
const photo = (name: string) => Promise.resolve(Buffer.from(name));
const data = { categories: [{ name: 'Gold', slug: 'gold', sort_order: 1 }], articles: [article('one'), article('two')] };

describe('storing the old articles', () => {
  it('creates categories, photos and articles, and gives photos in the text a size that fits the page', async () => {
    const server = fakeServer();
    expect(await storeArticles(server, data, photo)).toEqual({ articles: 2, categories: 1, photos: 6, skipped: 0 });
    expect(server.rows.blog[0]).toMatchObject({
      slug: 'one', category_ids: ['id-gold'], cover_image: '/uploads/website/card.webp', banner_image: '/uploads/website/banner.webp', status: 'DRAFT',
      content: '<p>Text</p><img src="/uploads/website/one.webp" alt="Ring" width="560" height="560">',
    });
    expect(server.rows.blog[0]).not.toHaveProperty('categories');
  });

  it('adds nothing twice, also when staff gave a draft another address', async () => {
    const server = fakeServer([{ slug: 'one', old_addresses: [] }, { slug: 'renamed', old_addresses: ['/blogs/two'] }], [{ id: 'c1', name: 'Gold!', slug: 'gold' }]);
    expect(await storeArticles(server, data, photo)).toEqual({ articles: 0, categories: 0, photos: 0, skipped: 2 });
    expect(server.uploads).toEqual([]);
  });

  it('only ever creates drafts', async () => {
    await expect(storeArticles(fakeServer(), { ...data, articles: [article('one', { status: 'ACTIVE' })] }, photo)).rejects.toThrow('draft');
  });

  it('stops when the server would remove something from a text', async () => {
    const server = fakeServer();
    server.content.create = (resource: string, body: any) => Promise.resolve({ id: `id-${body.slug}`, removed: resource === 'blog' ? ['script'] : [] });
    await expect(storeArticles(server, data, photo)).rejects.toThrow('script');
  });
});
