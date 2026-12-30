import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, SoldOutDisplay, Status } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import {
  BulkBlogPostDto,
  PreviewBlogPostDto,
  WebsiteAnnouncementDto,
  WebsiteBannerDto,
  WebsiteBlogCategoryDto,
  WebsiteBlogPostDto,
  WebsiteFaqDto,
  WebsiteGalleryItemDto,
  WebsiteOfferDto,
  WebsitePageDto,
  WebsiteSettingsDto,
  WebsiteTestimonialDto,
} from './dto/website-content.dto';
import { articleForWebsite, prepareArticle, publishDate } from './blog-article';
import { WebsiteRevalidator } from './website-revalidator.service';
import { clearWebsiteVisibilityCache } from '../products/website-visibility';

type Delegate = {
  findMany(args?: unknown): Promise<Record<string, unknown>[]>;
  findUnique(args: unknown): Promise<Record<string, unknown> | null>;
  findFirst(args: unknown): Promise<Record<string, unknown> | null>;
  create(args: unknown): Promise<Record<string, unknown>>;
  update(args: unknown): Promise<Record<string, unknown>>;
  delete(args: unknown): Promise<Record<string, unknown>>;
};

type ResourceConfig = {
  model: string;
  dto: new () => object;
  label: string;
  orderBy: unknown;
  dateFields?: string[];
  slugFrom?: string; // generate slug from this field when missing (blog)
  include?: unknown;
  brief?: unknown; // fields of the short list, without long texts
  uniqueSlug?: boolean;
};

const CATEGORY_ORDER = [{ sort_order: 'asc' as const }, { name: 'asc' as const }];

/** Content types editable from CMS > Website. The URL segment is the key. */
export const WEBSITE_RESOURCES = {
  announcements: {
    model: 'websiteAnnouncement',
    dto: WebsiteAnnouncementDto,
    label: 'Top bar message',
    orderBy: [{ sort_order: 'asc' }, { created_at: 'desc' }],
    dateFields: ['start_date', 'end_date'],
  },
  banners: {
    model: 'websiteBanner',
    dto: WebsiteBannerDto,
    label: 'Banner',
    orderBy: [{ position: 'asc' }, { sort_order: 'asc' }, { created_at: 'desc' }],
    dateFields: ['start_date', 'end_date'],
  },
  offers: {
    model: 'websiteOffer',
    dto: WebsiteOfferDto,
    label: 'Offer',
    orderBy: [{ sort_order: 'asc' }, { created_at: 'desc' }],
    dateFields: ['start_date', 'end_date'],
  },
  testimonials: {
    model: 'websiteTestimonial',
    dto: WebsiteTestimonialDto,
    label: 'Testimonial',
    orderBy: [{ sort_order: 'asc' }, { created_at: 'desc' }],
  },
  faqs: {
    model: 'websiteFaq',
    dto: WebsiteFaqDto,
    label: 'FAQ',
    orderBy: [{ sort_order: 'asc' }, { created_at: 'asc' }],
  },
  pages: {
    model: 'websitePage',
    dto: WebsitePageDto,
    label: 'Page',
    orderBy: [{ slug: 'asc' }],
    uniqueSlug: true,
  },
  blog: {
    model: 'websiteBlogPost',
    dto: WebsiteBlogPostDto,
    label: 'Blog post',
    orderBy: [{ published_at: { sort: 'desc', nulls: 'first' } }, { created_at: 'desc' }],
    dateFields: ['published_at'],
    slugFrom: 'title',
    uniqueSlug: true,
    include: { categories: { select: { id: true, name: true, slug: true }, orderBy: CATEGORY_ORDER } },
    brief: {
      id: true, title: true, slug: true, excerpt: true, cover_image: true, status: true, published_at: true, tags: true, author: true,
      created_at: true, updated_at: true, categories: { select: { id: true, name: true, slug: true }, orderBy: CATEGORY_ORDER },
    },
  },
  'blog-categories': {
    model: 'websiteBlogCategory',
    dto: WebsiteBlogCategoryDto,
    label: 'Category',
    orderBy: CATEGORY_ORDER,
    slugFrom: 'name',
    uniqueSlug: true,
    include: { _count: { select: { posts: true } } },
  },
  gallery: {
    model: 'websiteGalleryItem',
    dto: WebsiteGalleryItemDto,
    label: 'Gallery item',
    orderBy: [{ sort_order: 'asc' }, { created_at: 'desc' }],
  },
} satisfies Record<string, ResourceConfig>;

export type WebsiteResource = keyof typeof WEBSITE_RESOURCES;

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

/** Today's date in India as a UTC-midnight Date (matches @db.Date columns). */
export function todayInIndia(now = new Date()): Date {
  const ist = new Date(now.getTime() + 330 * 60_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

/** Prisma filter: ACTIVE and inside the optional start/end date window. */
export function activeWindow(now = new Date()) {
  const today = todayInIndia(now);
  return {
    status: Status.ACTIVE,
    AND: [
      { OR: [{ start_date: null }, { start_date: { lte: today } }] },
      { OR: [{ end_date: null }, { end_date: { gte: today } }] },
    ],
  };
}

/** Prisma filter: published articles, not those with a date in the future */
const liveArticle = (now: Date) => ({ status: Status.ACTIVE, published_at: { lte: now } });

@Injectable()
export class WebsiteContentService {
  private readonly logger = new Logger(WebsiteContentService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly revalidator: WebsiteRevalidator,
  ) {}

  /* ---------------- helpers ---------------- */

  private config(resource: string): ResourceConfig {
    const cfg = (WEBSITE_RESOURCES as Record<string, ResourceConfig>)[resource];
    if (!cfg) {
      throw new NotFoundException(
        `Unknown website content type '${resource}'. Use one of: ${Object.keys(WEBSITE_RESOURCES).join(', ')}`,
      );
    }
    return cfg;
  }

  private delegate(model: string): Delegate {
    return (this.prisma as unknown as Record<string, Delegate>)[model];
  }

  /** Validates a request body against the resource DTO (unknown fields are rejected). */
  async validateBody<T extends object>(dtoClass: new () => T, body: unknown, partial: boolean): Promise<T> {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException('Request body must be a JSON object');
    }
    const instance = plainToInstance(dtoClass, body);
    const errors = await validate(instance, {
      whitelist: true,
      forbidNonWhitelisted: true,
      skipMissingProperties: partial,
    });
    if (errors.length > 0) {
      const messages = errors.flatMap((e) =>
        e.constraints ? Object.values(e.constraints) : [`${e.property} is invalid`],
      );
      throw new BadRequestException(messages);
    }
    return instance;
  }

  private toData(cfg: ResourceConfig, dto: Record<string, unknown>): Record<string, unknown> {
    const data: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(dto)) {
      if (value === undefined) continue;
      if (cfg.dateFields?.includes(key)) {
        if (value === null) data[key] = null;
        else if (cfg.model === 'websiteBlogPost') data[key] = publishDate(String(value));
        else data[key] = new Date(String(value).length === 10 ? `${value}T00:00:00.000Z` : String(value));
      } else {
        data[key] = value;
      }
    }
    return data;
  }

  private needSlug(cfg: ResourceConfig, slug: unknown) {
    if (!cfg.uniqueSlug || slug) return;
    // A title in Gujarati or Hindi has no letters for a web address
    throw new BadRequestException(cfg.slugFrom ? 'Please write a web address in English letters, for example gold-care-tips' : 'slug is required');
  }

  private handleWriteError(error: unknown, cfg: ResourceConfig): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        const field = String(error.meta?.target ?? '').includes('name') ? 'name' : 'slug';
        throw new ConflictException(`A ${cfg.label.toLowerCase()} with this ${field} already exists`);
      }
      if (error.code === 'P2025' && String(error.meta?.cause ?? '').includes('to be connected')) {
        throw new BadRequestException('One of the categories does not exist any more. Please choose again.');
      }
      if (error.code === 'P2025') throw new NotFoundException(`${cfg.label} not found`);
    }
    throw error;
  }

  /* ---------------- admin CRUD ---------------- */

  /** `brief` leaves out the long texts, where the content type has any. */
  async list(resource: string, brief = false) {
    const cfg = this.config(resource);
    const fields = brief && cfg.brief ? { select: cfg.brief } : cfg.include ? { include: cfg.include } : {};
    return this.delegate(cfg.model).findMany({ orderBy: cfg.orderBy, ...fields });
  }

  async findOne(resource: string, id: string) {
    const cfg = this.config(resource);
    const row = await this.delegate(cfg.model).findUnique({ where: { id }, ...(cfg.include ? { include: cfg.include } : {}) });
    if (!row) throw new NotFoundException(`${cfg.label} not found`);
    return row;
  }

  async create(resource: string, body: unknown) {
    const cfg = this.config(resource);
    const dto = (await this.validateBody(cfg.dto, body, false)) as Record<string, unknown>;
    const data = this.toData(cfg, dto);
    if (cfg.slugFrom && !data.slug) data.slug = slugify(String(data[cfg.slugFrom] ?? ''));
    this.needSlug(cfg, data.slug);
    const removed = cfg.model === 'websiteBlogPost' ? prepareArticle(data, null) : undefined;
    try {
      const row = await this.delegate(cfg.model).create({ data, ...(cfg.include ? { include: cfg.include } : {}) });
      void this.revalidator.refresh();
      return removed ? { ...row, removed } : row;
    } catch (error) {
      this.handleWriteError(error, cfg);
    }
  }

  async update(resource: string, id: string, body: unknown) {
    const cfg = this.config(resource);
    const existing = await this.findOne(resource, id);
    const dto = (await this.validateBody(cfg.dto, body, true)) as Record<string, unknown>;
    const data = this.toData(cfg, dto);
    if (cfg.slugFrom && data.slug === null) {
      data.slug = slugify(String(data[cfg.slugFrom] ?? existing[cfg.slugFrom] ?? ''));
      this.needSlug(cfg, data.slug);
    }
    const removed = cfg.model === 'websiteBlogPost' ? prepareArticle(data, existing) : undefined;
    try {
      const row = await this.delegate(cfg.model).update({ where: { id }, data, ...(cfg.include ? { include: cfg.include } : {}) });
      void this.revalidator.refresh();
      return removed ? { ...row, removed } : row;
    } catch (error) {
      this.handleWriteError(error, cfg);
    }
  }

  /** The same state and/or date for several articles: all of them are saved, or none. The rules for the date are those of one article. */
  async updateArticles({ ids, status, published_at }: BulkBlogPostDto) {
    if (!status && !published_at) throw new BadRequestException('Choose a state or a date');
    const articles = await this.prisma.websiteBlogPost.findMany({ where: { id: { in: ids } }, select: { id: true, status: true, published_at: true } });
    await this.prisma.$transaction(
      articles.map((article) => {
        const data = { ...(status && { status }), ...(published_at && { published_at: publishDate(published_at) }) };
        prepareArticle(data, article);
        return this.prisma.websiteBlogPost.update({ where: { id: article.id }, data });
      }),
    );
    void this.revalidator.refresh();
    return { updated: articles.length };
  }

  async remove(resource: string, id: string) {
    const cfg = this.config(resource);
    try {
      await this.delegate(cfg.model).delete({ where: { id } });
      void this.revalidator.refresh();
      return { id, deleted: true };
    } catch (error) {
      this.handleWriteError(error, cfg);
    }
  }

  async getSettings() {
    return (
      (await this.prisma.websiteSettings.findUnique({ where: { id: 'default' } })) ?? {
        id: 'default',
        tagline: null,
        phone_display: null,
        phone_tel: null,
        whatsapp_number: null,
        email: null,
        instagram_url: null,
        facebook_url: null,
        youtube_url: null,
        sold_out_display: SoldOutDisplay.SHOW_UNAVAILABLE,
        updated_at: null,
      }
    );
  }

  async updateSettings(body: unknown) {
    const dto = (await this.validateBody(WebsiteSettingsDto, body, true)) as Record<string, unknown>;
    const data = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined));
    const row = await this.prisma.websiteSettings.upsert({
      where: { id: 'default' },
      create: { id: 'default', ...data },
      update: data,
    });
    if ('sold_out_display' in data) {
      // Products are re-checked by the search worker, which also refreshes the website pages
      clearWebsiteVisibilityCache();
      await this.prisma.searchOutbox.create({ data: { product_id: null } });
    }
    void this.revalidator.refresh();
    return row;
  }

  /* ---------------- public (website) ---------------- */

  /** Everything the website layout and home page need, in one call. Only ACTIVE, in-date items. */
  async publicContent(now = new Date()) {
    const window = activeWindow(now);
    const active = { status: Status.ACTIVE };
    const [settings, announcements, banners, offers, testimonials, faqs] = await Promise.all([
      this.prisma.websiteSettings.findUnique({ where: { id: 'default' } }),
      this.prisma.websiteAnnouncement.findMany({ where: window, orderBy: [{ sort_order: 'asc' }, { created_at: 'desc' }] }),
      this.prisma.websiteBanner.findMany({ where: window, orderBy: [{ sort_order: 'asc' }, { created_at: 'desc' }] }),
      this.prisma.websiteOffer.findMany({ where: window, orderBy: [{ sort_order: 'asc' }, { created_at: 'desc' }] }),
      this.prisma.websiteTestimonial.findMany({ where: active, orderBy: [{ sort_order: 'asc' }, { created_at: 'desc' }] }),
      this.prisma.websiteFaq.findMany({ where: active, orderBy: [{ sort_order: 'asc' }, { created_at: 'asc' }] }),
    ]);
    return { settings, announcements, banners, offers, testimonials, faqs };
  }

  async publicPage(slug: string) {
    const page = await this.prisma.websitePage.findFirst({ where: { slug, status: Status.ACTIVE } });
    if (!page) throw new NotFoundException('Page not found');
    return page;
  }

  async publicBlog(query: { page?: number; limit?: number; tag?: string; category?: string }, now = new Date()) {
    const limit = Math.min(query.limit ?? 12, 50);
    const page = Math.max(query.page ?? 1, 1);
    const where: Prisma.WebsiteBlogPostWhereInput = {
      ...liveArticle(now),
      ...(query.tag ? { tags: { has: query.tag } } : {}),
      ...(query.category ? { categories: { some: { slug: query.category } } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.websiteBlogPost.findMany({
        where,
        orderBy: [{ published_at: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          title: true,
          slug: true,
          excerpt: true,
          cover_image: true,
          author: true,
          tags: true,
          published_at: true,
          updated_at: true,
          banner_image: true,
          categories: { select: { name: true, slug: true }, orderBy: CATEGORY_ORDER },
        },
      }),
      this.prisma.websiteBlogPost.count({ where }),
    ]);
    return { items, meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) } };
  }

  async publicBlogPost(slug: string, now = new Date()) {
    const post = await this.prisma.websiteBlogPost.findFirst({
      where: { slug, ...liveArticle(now) },
      include: { categories: { select: { name: true, slug: true }, orderBy: CATEGORY_ORDER } },
    });
    if (!post) throw new NotFoundException('Article not found');
    const { focus_keyword: _keyword, old_addresses: _addresses, ...shown } = post;
    const { html, css, scope } = articleForWebsite(post, post.id);
    return { ...shown, content: html, content_css: css, content_scope: scope };
  }

  /** Categories that have at least one live article */
  async publicBlogCategories(now = new Date()) {
    const posts = liveArticle(now);
    const rows = await this.prisma.websiteBlogCategory.findMany({
      where: { posts: { some: posts } },
      orderBy: CATEGORY_ORDER,
      select: { name: true, slug: true, description: true, _count: { select: { posts: { where: posts } } } },
    });
    return rows.map(({ _count, ...category }) => ({ ...category, articles: _count.posts }));
  }

  /** The live article that had this address before, here or on the old website */
  async articleOfOldAddress(path: string, now = new Date()) {
    const post = await this.prisma.websiteBlogPost.findFirst({ where: { old_addresses: { has: path }, ...liveArticle(now) }, select: { slug: true } });
    if (!post) throw new NotFoundException('Article not found');
    return post;
  }

  /** What the website would show; nothing is saved */
  previewArticle(dto: PreviewBlogPostDto) {
    return articleForWebsite(dto, 'preview');
  }

  async publicGallery() {
    return this.prisma.websiteGalleryItem.findMany({
      where: { status: Status.ACTIVE },
      orderBy: [{ sort_order: 'asc' }, { created_at: 'desc' }],
    });
  }
}
