import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, Status } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { activeWindow, slugify, todayInIndia, WebsiteContentService } from './website-content.service';

function delegate() {
  return {
    findMany: vi.fn().mockResolvedValue([]),
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(async ({ data }) => ({ id: 'new-id', ...data })),
    update: vi.fn(async ({ data }) => ({ id: 'x', ...data })),
    delete: vi.fn().mockResolvedValue({}),
    count: vi.fn().mockResolvedValue(0),
    upsert: vi.fn(async ({ create }) => create),
  };
}

describe('WebsiteContentService', () => {
  let prisma: Record<string, ReturnType<typeof delegate>>;
  let revalidator: { refresh: ReturnType<typeof vi.fn> };
  let service: WebsiteContentService;

  beforeEach(() => {
    prisma = {
      websiteAnnouncement: delegate(),
      websiteBanner: delegate(),
      websiteOffer: delegate(),
      websiteTestimonial: delegate(),
      websiteFaq: delegate(),
      websitePage: delegate(),
      websiteBlogPost: delegate(),
      websiteBlogCategory: delegate(),
      websiteGalleryItem: delegate(),
      websiteSettings: delegate(),
    };
    revalidator = { refresh: vi.fn().mockResolvedValue(undefined) };
    service = new WebsiteContentService(prisma as never, revalidator as never);
  });

  describe('helpers', () => {
    it('slugify makes URL-safe slugs', () => {
      expect(slugify('Gold Care: Tips & Tricks!')).toBe('gold-care-tips-and-tricks');
    });

    it('todayInIndia uses IST (UTC+5:30) for the calendar date', () => {
      // 20:00 UTC on 7 Dec = 01:30 IST on 8 Dec
      expect(todayInIndia(new Date('2026-12-07T20:00:00Z')).toISOString()).toBe('2026-12-08T00:00:00.000Z');
    });

    it('activeWindow filters ACTIVE items inside the date window', () => {
      const w = activeWindow(new Date('2026-12-08T06:00:00Z'));
      expect(w.status).toBe(Status.ACTIVE);
      expect(JSON.stringify(w.AND)).toContain('2026-12-08T00:00:00.000Z');
    });
  });

  describe('several articles together', () => {
    const DAY = new Date('2027-01-04T18:30:00.000Z'); // 5 January in India
    const saved = () => Object.fromEntries(prisma.websiteBlogPost.update.mock.calls.map(([{ where, data }]: any) => [where.id, data]));
    beforeEach(() => {
      (prisma as any).$transaction = vi.fn((work: Promise<unknown>[]) => Promise.all(work));
      prisma.websiteBlogPost.findMany.mockResolvedValue([
        { id: 'a', status: 'DRAFT', published_at: null },
        { id: 'b', status: 'INACTIVE', published_at: new Date('2026-03-01T10:00:00Z') },
      ]);
    });

    it('get the same state and date', async () => {
      expect(await service.updateArticles({ ids: ['a', 'b'], status: 'ACTIVE', published_at: '2027-01-05' })).toEqual({ updated: 2 });
      expect(saved()).toEqual({ a: { status: 'ACTIVE', published_at: DAY }, b: { status: 'ACTIVE', published_at: DAY } });
      expect(revalidator.refresh).toHaveBeenCalledTimes(1);
    });

    it('keep their own date when only the state changes; one without a date gets today when it goes live', async () => {
      await service.updateArticles({ ids: ['a', 'b'], status: 'ACTIVE' });
      expect(saved().a.published_at).toBeInstanceOf(Date);
      expect(saved().b).toEqual({ status: 'ACTIVE' });
    });

    it('keep their own state when only the date changes', async () => {
      await service.updateArticles({ ids: ['a', 'b'], published_at: '2027-01-05' });
      expect(saved()).toEqual({ a: { published_at: DAY }, b: { published_at: DAY } });
    });

    it('are not touched when there is nothing to change', async () => {
      await expect(service.updateArticles({ ids: ['a'] })).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.websiteBlogPost.update).not.toHaveBeenCalled();
    });
  });

  describe('create', () => {
    it('rejects an unknown content type', async () => {
      await expect(service.create('popups', {})).rejects.toBeInstanceOf(NotFoundException);
    });

    it('creates a top bar message, converts dates and refreshes the website', async () => {
      const row = await service.create('announcements', {
        message: '  Festive offer  ',
        link: '/offers',
        start_date: '2026-12-01',
        end_date: '',
      });
      expect(prisma.websiteAnnouncement.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          message: 'Festive offer',
          link: '/offers',
          start_date: new Date('2026-12-01T00:00:00.000Z'),
          end_date: null,
        }),
      });
      expect(row).toMatchObject({ id: 'new-id' });
      expect(revalidator.refresh).toHaveBeenCalled();
    });

    it('rejects unsafe links (javascript:, protocol-relative)', async () => {
      await expect(service.create('announcements', { message: 'x', link: 'javascript:alert(1)' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(service.create('offers', { title: 'x', link: '//evil.example.com' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('rejects unknown fields', async () => {
      const err = (await service.create('faqs', { question: 'Q', answer: 'A', hacked: true }).catch((e) => e)) as BadRequestException;
      expect(err).toBeInstanceOf(BadRequestException);
      expect(JSON.stringify(err.getResponse())).toContain('property hacked should not exist');
    });

    it('requires mandatory fields', async () => {
      await expect(service.create('banners', { title: 'No image' })).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a rating outside 1-5', async () => {
      await expect(service.create('testimonials', { customer_name: 'A', message: 'Nice', rating: 9 })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('generates a blog slug from the title and sets the publish date when published', async () => {
      await service.create('blog', { title: 'How to Care for Gold', content: 'Body', status: 'ACTIVE' });
      const data = prisma.websiteBlogPost.create.mock.calls[0][0].data;
      expect(data.slug).toBe('how-to-care-for-gold');
      expect(data.published_at).toBeInstanceOf(Date);
    });

    it('keeps blog drafts unpublished', async () => {
      await service.create('blog', { title: 'Draft', content: 'Body' });
      expect(prisma.websiteBlogPost.create.mock.calls[0][0].data.published_at).toBeUndefined();
    });

    it('turns a duplicate slug into a 409 Conflict', async () => {
      prisma.websitePage.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'test' }),
      );
      await expect(service.create('pages', { slug: 'about', title: 'About', content: 'x' })).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('rejects page slugs with spaces or capitals', async () => {
      await expect(service.create('pages', { slug: 'About Us', title: 'About', content: 'x' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('update / remove', () => {
    it('returns 404 for a missing item', async () => {
      prisma.websiteFaq.findUnique.mockResolvedValue(null);
      await expect(service.update('faqs', 'missing', { answer: 'x' })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('updates only the fields sent', async () => {
      prisma.websiteFaq.findUnique.mockResolvedValue({ id: 'f1', question: 'Q', answer: 'A' });
      await service.update('faqs', 'f1', { status: 'INACTIVE' });
      expect(prisma.websiteFaq.update).toHaveBeenCalledWith({ where: { id: 'f1' }, data: { status: 'INACTIVE' } });
    });

    it('sets published_at the first time a blog post is published', async () => {
      prisma.websiteBlogPost.findUnique.mockResolvedValue({ id: 'b1', title: 'T', published_at: null });
      await service.update('blog', 'b1', { status: 'ACTIVE' });
      expect(prisma.websiteBlogPost.update.mock.calls[0][0].data.published_at).toBeInstanceOf(Date);
    });

    it('keeps the publish date of a live article when the date field is cleared', async () => {
      const published = new Date('2026-11-01T00:00:00Z');
      prisma.websiteBlogPost.findUnique.mockResolvedValue({ id: 'b1', title: 'T', status: 'ACTIVE', published_at: published });
      await service.update('blog', 'b1', { published_at: '', excerpt: 'New summary' });
      expect(prisma.websiteBlogPost.update.mock.calls[0][0].data.published_at).toEqual(published);
    });

    it('lets a draft keep an empty publish date', async () => {
      prisma.websiteBlogPost.findUnique.mockResolvedValue({ id: 'b2', title: 'T', status: 'DRAFT', published_at: null });
      await service.update('blog', 'b2', { published_at: '' });
      expect(prisma.websiteBlogPost.update.mock.calls[0][0].data.published_at).toBeNull();
    });

    it('deletes an item and refreshes the website', async () => {
      await expect(service.remove('gallery', 'g1')).resolves.toEqual({ id: 'g1', deleted: true });
      expect(revalidator.refresh).toHaveBeenCalled();
    });

    it('turns a missing delete target into 404', async () => {
      prisma.websiteGalleryItem.delete.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('missing', { code: 'P2025', clientVersion: 'test' }),
      );
      await expect(service.remove('gallery', 'nope')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('blog articles', () => {
    const existing = {
      id: 'b1', title: 'Gold care', slug: 'gold-care', status: 'ACTIVE', content: '<p>Old</p>', content_format: 'RICH', content_css: null,
      published_at: new Date('2026-12-01T09:15:00Z'), old_addresses: [] as string[],
    };
    const created = () => prisma.websiteBlogPost.create.mock.calls[0][0].data;
    const updated = () => prisma.websiteBlogPost.update.mock.calls[0][0].data;
    beforeEach(() => prisma.websiteBlogPost.findUnique.mockResolvedValue(existing));

    it('cleans the visual editor and own HTML, and says what was removed', async () => {
      const row = await service.create('blog', { title: 'A', content: '<h1>Care</h1><script>x</script>', content_format: 'RICH' });
      expect(created().content).toBe('<h2>Care</h2>');
      expect(row).toMatchObject({ removed: ['a script'] });
    });

    it('saves plain text as it is', async () => {
      await service.create('blog', { title: 'A', content: '## Care\n\n5 < 6 <b>' });
      expect(created().content).toBe('## Care\n\n5 < 6 <b>');
    });

    it('refuses an article of which nothing is left, and CSS with a mistake', async () => {
      await expect(service.create('blog', { title: 'A', content: '<script>x</script>', content_format: 'HTML' })).rejects.toThrow(/no text/);
      await expect(service.create('blog', { title: 'A', content: '<p>x</p>', content_format: 'HTML', content_css: '.a{' })).rejects.toThrow(/CSS/);
    });

    it('cleans with the format that is saved when only the text is sent', async () => {
      await service.update('blog', 'b1', { content: '<p onclick="x">New</p>' });
      expect(updated().content).toBe('<p>New</p>');
    });

    it('drops the CSS when the article goes to the visual editor', async () => {
      prisma.websiteBlogPost.findUnique.mockResolvedValue({ ...existing, content_format: 'HTML', content_css: '.a{color:red}' });
      await service.update('blog', 'b1', { content: '<p>x</p>', content_format: 'RICH' });
      expect(updated().content_css).toBeNull();
    });

    it('starts an article at midnight in India', async () => {
      await service.create('blog', { title: 'A', content: 'x', published_at: '2027-01-05' });
      expect(created().published_at.toISOString()).toBe('2027-01-04T18:30:00.000Z');
    });

    it('keeps the exact time when the same day is sent again', async () => {
      await service.update('blog', 'b1', { published_at: '2026-12-01' });
      expect(updated().published_at).toEqual(existing.published_at);
    });

    it('remembers the earlier address of a live article, and forgets it when it is used again', async () => {
      await service.update('blog', 'b1', { slug: 'gold-care-tips' });
      expect(updated().old_addresses).toEqual(['/blog/gold-care']);
      prisma.websiteBlogPost.update.mockClear();
      prisma.websiteBlogPost.findUnique.mockResolvedValue({ ...existing, slug: 'gold-care-tips', old_addresses: ['/blog/gold-care', '/blogs/Gold'] });
      await service.update('blog', 'b1', { slug: 'gold-care' });
      expect(updated().old_addresses).toEqual(['/blogs/Gold', '/blog/gold-care-tips']);
    });

    it('does not remember the address of a draft that was never shown', async () => {
      prisma.websiteBlogPost.findUnique.mockResolvedValue({ ...existing, status: 'DRAFT', published_at: null });
      await service.update('blog', 'b1', { slug: 'other' });
      expect(updated().old_addresses).toBeUndefined();
    });

    it('asks for an address when the title has no English letters', async () => {
      await expect(service.create('blog', { title: 'સોનાની સંભાળ', content: 'x' })).rejects.toThrow(/web address in English letters/);
    });

    it('sets the categories', async () => {
      const id = '4a4c1a0e-0d5c-4a51-9a53-0a4f7d1c0001';
      await service.create('blog', { title: 'A', content: 'x', category_ids: [id] });
      expect(created()).toMatchObject({ categories: { connect: [{ id }] } });
      expect(created().category_ids).toBeUndefined();
      await service.update('blog', 'b1', { category_ids: [] });
      expect(updated()).toMatchObject({ categories: { set: [] } });
    });

    it('takes only earlier addresses of the blog', async () => {
      await service.create('blog', { title: 'A', content: 'x', old_addresses: ['/blogs?journal_blog_post_id=54', '/blogs/Sara,Chef,2025'] });
      expect(created().old_addresses).toHaveLength(2);
      await expect(service.create('blog', { title: 'A', content: 'x', old_addresses: ['//evil.example'] })).rejects.toBeInstanceOf(BadRequestException);
    });

    it('makes the address of a category from its name', async () => {
      await service.create('blog-categories', { name: 'Festivals & Culture' });
      expect(prisma.websiteBlogCategory.create.mock.calls[0][0].data.slug).toBe('festivals-and-culture');
    });

    it('previews without saving', () => {
      expect(service.previewArticle({ content: '<h1>A</h1><form></form>', content_format: 'HTML', content_css: 'h2{color:red}' })).toEqual({
        html: '<h2>A</h2>', css: '.blog-own-preview h2{color:red}', scope: 'blog-own-preview', removed: ['a form'],
      });
    });

    it('shows a clean article to the website, with its CSS limited, and without internal details', async () => {
      prisma.websiteBlogPost.findFirst.mockResolvedValue({
        ...existing, id: '1a2b3c4d-0000-4000-8000-000000000000', content_format: 'HTML', content: '<p>x</p><script>bad()</script>', content_css: 'p{color:red}',
        focus_keyword: 'secret plan', old_addresses: ['/blogs/x'], categories: [],
      });
      const post = await service.publicBlogPost('gold-care');
      expect(post).toMatchObject({ content: '<p>x</p>', content_css: '.blog-own-1a2b3c4d p{color:red}', content_scope: 'blog-own-1a2b3c4d' });
      expect(post).not.toHaveProperty('focus_keyword');
      expect(post).not.toHaveProperty('old_addresses');
    });
  });

  describe('settings', () => {
    it('returns empty defaults before anything is saved', async () => {
      prisma.websiteSettings.findUnique.mockResolvedValue(null);
      await expect(service.getSettings()).resolves.toMatchObject({ id: 'default', tagline: null });
    });

    it('validates phone and WhatsApp formats', async () => {
      await expect(service.updateSettings({ whatsapp_number: '+91 99133 87779' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.updateSettings({ instagram_url: 'https://evil.example.com/x' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('upserts the single settings row', async () => {
      await service.updateSettings({ whatsapp_number: '919913387779', tagline: 'Since 1927' });
      expect(prisma.websiteSettings.upsert).toHaveBeenCalledWith({
        where: { id: 'default' },
        create: { id: 'default', whatsapp_number: '919913387779', tagline: 'Since 1927' },
        update: { whatsapp_number: '919913387779', tagline: 'Since 1927' },
      });
    });
  });

  describe('public', () => {
    it('content bundle only asks for active, in-date items', async () => {
      prisma.websiteSettings.findUnique.mockResolvedValue(null);
      await service.publicContent(new Date('2026-12-08T06:00:00Z'));
      const bannerWhere = prisma.websiteBanner.findMany.mock.calls[0][0].where;
      expect(bannerWhere.status).toBe(Status.ACTIVE);
      expect(prisma.websiteFaq.findMany.mock.calls[0][0].where).toEqual({ status: Status.ACTIVE });
    });

    it('unpublished or future blog posts are hidden', async () => {
      prisma.websiteBlogPost.findFirst.mockResolvedValue(null);
      await expect(service.publicBlogPost('future')).rejects.toBeInstanceOf(NotFoundException);
      const where = prisma.websiteBlogPost.findFirst.mock.calls[0][0].where;
      expect(where.status).toBe(Status.ACTIVE);
      expect(where.published_at.lte).toBeInstanceOf(Date);
    });

    it('gives articles of the same day a fixed place, so that no page misses or repeats one', async () => {
      await service.publicBlog({ page: 2 });
      expect(prisma.websiteBlogPost.findMany.mock.lastCall[0].orderBy).toEqual([{ published_at: 'desc' }, { id: 'asc' }]);
    });

    it('blog list is paginated with metadata', async () => {
      prisma.websiteBlogPost.count.mockResolvedValue(25);
      const res = await service.publicBlog({ page: 2, limit: 10 });
      expect(res.meta).toEqual({ total: 25, page: 2, limit: 10, totalPages: 3 });
      expect(prisma.websiteBlogPost.findMany.mock.calls[0][0]).toMatchObject({ skip: 10, take: 10 });
    });

    it('missing or inactive pages return 404', async () => {
      prisma.websitePage.findFirst.mockResolvedValue(null);
      await expect(service.publicPage('secret')).rejects.toBeInstanceOf(NotFoundException);
    });
  });
});
