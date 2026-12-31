import 'server-only';
import { cache } from 'react';
import {
  announcements as defaultAnnouncements,
  contentPages,
  faqs as defaultFaqs,
  heroBanners as defaultBanners,
  offers as defaultOffers,
  site,
  testimonials as defaultTestimonials,
  type Announcement,
  type Faq,
  type HeroBanner,
  type Offer,
  type Testimonial,
} from '@/config/site';
import { isActiveWindow, num, str } from '@/lib/utils/format';
import { absoluteMediaUrl, apiGet, apiGetWithStatus, backendOrigin, unwrapData } from './client';
import { prepareArticle, type PreparedArticle } from '@/lib/content/article';
import { parseContent, type PageBlock } from '@/lib/content/parse';

export type { PageBlock };

/**
 * Website content managed in CMS > Website. Every section falls back to the built-in
 * content in config/site.ts when the CMS has nothing for it (or the backend is down),
 * so the website never shows an empty top bar, hero or FAQ list.
 *
 * Cached under the "website" tag: the backend calls /api/revalidate after every CMS edit.
 */

type Raw = Record<string, unknown>;
const TAGS = ['website'];
const REVALIDATE = 300;

export type SiteContact = { whatsapp: string; phoneDisplay: string; phoneTel: string; email: string };
export type SiteSocial = Record<'instagram' | 'facebook' | 'youtube', string>;
export type SiteSettings = { tagline: string; contact: SiteContact; social: SiteSocial };

export type WebsiteContent = SiteSettings & {
  announcements: Announcement[];
  heroBanners: HeroBanner[];
  offers: Offer[];
  testimonials: Testimonial[];
  faqs: Faq[];
};

function list(value: unknown): Raw[] {
  return Array.isArray(value) ? (value as Raw[]) : [];
}

function date(value: unknown): string | undefined {
  const s = str(value);
  return s ? s.slice(0, 10) : undefined;
}

export const DEFAULT_SETTINGS: SiteSettings = {
  tagline: site.tagline,
  contact: { ...site.contact },
  social: { ...site.social },
};

function mapSettings(raw: Raw | null): SiteSettings {
  if (!raw) return DEFAULT_SETTINGS;
  return {
    tagline: str(raw.tagline) ?? site.tagline,
    contact: {
      whatsapp: str(raw.whatsapp_number)?.replace(/\D/g, '') || site.contact.whatsapp,
      phoneDisplay: str(raw.phone_display) ?? site.contact.phoneDisplay,
      phoneTel: str(raw.phone_tel) ?? site.contact.phoneTel,
      email: str(raw.email) ?? site.contact.email,
    },
    social: {
      instagram: str(raw.instagram_url) ?? site.social.instagram,
      facebook: str(raw.facebook_url) ?? site.social.facebook,
      youtube: str(raw.youtube_url) ?? site.social.youtube,
    },
  };
}

const mapAnnouncement = (r: Raw): Announcement | null => {
  const message = str(r.message);
  return message ? { message, href: str(r.link), startDate: date(r.start_date), endDate: date(r.end_date) } : null;
};

const mapBanner = (r: Raw): HeroBanner | null => {
  const title = str(r.title);
  const imageDesktop = absoluteMediaUrl(str(r.image_desktop));
  if (!title || !imageDesktop) return null;
  if (r.position && r.position !== 'HOME_HERO') return null;
  return {
    title,
    subtitle: str(r.subtitle),
    eyebrow: str(r.eyebrow),
    imageDesktop,
    imageMobile: absoluteMediaUrl(str(r.image_mobile)),
    alt: str(r.alt_text) ?? title,
    href: str(r.link),
    buttonText: str(r.button_text),
  };
};

const mapOffer = (r: Raw): Offer | null => {
  const title = str(r.title);
  const image = absoluteMediaUrl(str(r.image_url));
  if (!title || !image) return null;
  return {
    title,
    description: str(r.description) ?? '',
    image,
    alt: str(r.alt_text) ?? title,
    href: str(r.link),
    terms: str(r.terms),
    startDate: date(r.start_date),
    endDate: date(r.end_date),
  };
};

const mapTestimonial = (r: Raw): Testimonial | null => {
  const name = str(r.customer_name);
  const message = str(r.message);
  if (!name || !message) return null;
  const rating = num(r.rating);
  return { name, message, city: str(r.city), rating: rating && rating >= 1 && rating <= 5 ? rating : undefined };
};

const mapFaq = (r: Raw): Faq | null => {
  const question = str(r.question);
  const answer = str(r.answer);
  return question && answer ? { question, answer, category: str(r.category) } : null;
};

function mapped<T>(rows: unknown, fn: (r: Raw) => T | null): T[] {
  return list(rows)
    .map(fn)
    .filter((x): x is T => x !== null);
}

/** Uses the CMS items when there are any, otherwise the built-in defaults. */
function orDefault<T>(cms: T[], fallback: T[]): T[] {
  return cms.length > 0 ? cms : fallback;
}

export const getWebsiteContent = cache(async (): Promise<WebsiteContent> => {
  const data = unwrapData<Raw>(await apiGet('/website/content', { tags: TAGS, revalidate: REVALIDATE }));
  const settings = mapSettings((data?.settings as Raw | null) ?? null);

  const cmsAnnouncements = mapped(data?.announcements, mapAnnouncement);
  const announcements = orDefault(
    cmsAnnouncements,
    defaultAnnouncements.filter((a) => isActiveWindow(a.startDate, a.endDate)),
  );

  return {
    ...settings,
    // The tagline always leads the top bar; CMS messages (or the defaults) follow.
    announcements: [
      { message: settings.tagline },
      ...announcements.filter((a) => a.message.trim().toLowerCase() !== settings.tagline.trim().toLowerCase()),
    ],
    heroBanners: orDefault(mapped(data?.banners, mapBanner), defaultBanners),
    offers: orDefault(
      mapped(data?.offers, mapOffer),
      defaultOffers.filter((o) => isActiveWindow(o.startDate, o.endDate)),
    ),
    testimonials: orDefault(mapped(data?.testimonials, mapTestimonial), defaultTestimonials),
    faqs: orDefault(mapped(data?.faqs, mapFaq), defaultFaqs),
  };
});

/* ----------------------------- Content pages ----------------------------- */

export type CmsPage = {
  slug: string;
  title: string;
  description: string;
  body: PageBlock[];
  seoTitle?: string;
  seoDescription?: string;
  /** True when the CMS has no such page and the built-in one is used. */
  builtIn?: boolean;
};

export type BuiltInPageSlug = keyof typeof contentPages;

function builtInPage(slug: string): CmsPage | null {
  const page = (contentPages as Record<string, (typeof contentPages)[BuiltInPageSlug]>)[slug];
  return page ? { slug, title: page.title, description: page.description, body: page.body, builtIn: true } : null;
}

/** CMS page if published, otherwise the built-in page (for about and the policies). */
export const getPage = cache(async (slug: string): Promise<CmsPage | null> => {
  const raw = unwrapData<Raw>(await apiGet(`/website/pages/${encodeURIComponent(slug)}`, { tags: TAGS, revalidate: REVALIDATE }));
  const title = str(raw?.title);
  const content = str(raw?.content);
  if (raw && title && content && raw.status !== 'INACTIVE') {
    return {
      slug,
      title,
      description: str(raw.description) ?? '',
      body: parseContent(content),
      seoTitle: str(raw.seo_title),
      seoDescription: str(raw.seo_description),
    };
  }
  return builtInPage(slug);
});

/* --------------------------------- Blog ---------------------------------- */

export type BlogSummary = {
  slug: string;
  title: string;
  excerpt?: string;
  coverImage?: string;
  author?: string;
  bannerImage?: string;
  tags: string[];
  categories: { name: string; slug: string }[];
  publishedAt?: string;
  updatedAt?: string;
};
export type BlogPost = BlogSummary & {
  /** Plain text articles */
  body: PageBlock[];
  /** Articles of the visual editor or with own HTML; `css` works only inside the class `scope` */
  article?: PreparedArticle & { css: string; scope: string };
  words: number;
  seoTitle?: string;
  seoDescription?: string;
};
export type BlogCategory = { name: string; slug: string; description?: string; articles: number };

function mapBlogSummary(r: Raw): BlogSummary | null {
  const slug = str(r.slug);
  const title = str(r.title);
  if (!slug || !title) return null;
  return {
    slug,
    title,
    excerpt: str(r.excerpt),
    coverImage: absoluteMediaUrl(str(r.cover_image)),
    author: str(r.author),
    bannerImage: absoluteMediaUrl(str(r.banner_image)),
    tags: Array.isArray(r.tags) ? r.tags.filter((t): t is string => typeof t === 'string') : [],
    categories: mapped(r.categories, (c) => {
      const [name, categorySlug] = [str(c.name), str(c.slug)];
      return name && categorySlug ? { name, slug: categorySlug } : null;
    }),
    publishedAt: str(r.published_at),
    updatedAt: str(r.updated_at),
  };
}

export const getBlogPosts = cache(
  async (page = 1, tag?: string, category?: string, limit = 12): Promise<{ items: BlogSummary[]; page: number; limit: number; totalPages: number; total: number }> => {
    const payload = await apiGet('/website/blog', { tags: TAGS, revalidate: REVALIDATE, query: { page, limit, tag, category } });
    const data = unwrapData<{ items?: unknown; meta?: Raw }>(payload);
    const items = mapped(data?.items, mapBlogSummary);
    return {
      items,
      page: num(data?.meta?.page) ?? page,
      limit: num(data?.meta?.limit) ?? limit,
      totalPages: num(data?.meta?.totalPages) ?? 1,
      total: num(data?.meta?.total) ?? items.length,
    };
  },
);

export const getBlogPost = cache(async (slug: string): Promise<BlogPost | null> => {
  const { status, data } = await apiGetWithStatus(`/website/blog/${encodeURIComponent(slug)}`, { tags: TAGS, revalidate: REVALIDATE });
  // "Not found" would make Google forget the article, so a server that is down must not look like one that is gone
  if (!data && status !== 404 && status !== 400) throw new Error(`The article could not be loaded (status ${status})`);
  const raw = unwrapData<Raw>(data);
  const summary = raw ? mapBlogSummary(raw) : null;
  const content = str(raw?.content);
  if (!raw || !summary || !content) return null;
  const seo = { seoTitle: str(raw.seo_title), seoDescription: str(raw.seo_description) };
  if (raw.content_format === 'RICH' || raw.content_format === 'HTML') {
    const article = prepareArticle(content, backendOrigin());
    return { ...summary, ...seo, body: [], article: { ...article, css: str(raw.content_css) ?? '', scope: str(raw.content_scope) ?? '' }, words: article.words };
  }
  return { ...summary, ...seo, body: parseContent(content), words: content.split(/\s+/).filter(Boolean).length };
});

/** Categories with at least one published article */
export const getBlogCategories = cache(async (): Promise<BlogCategory[]> => {
  const payload = await apiGet('/website/blog-categories', { tags: TAGS, revalidate: REVALIDATE });
  const data = (payload as { data?: unknown } | null)?.data ?? payload;
  return mapped(data, (r) => {
    const [name, slug] = [str(r.name), str(r.slug)];
    return name && slug ? { name, slug, description: str(r.description), articles: num(r.articles) ?? 0 } : null;
  });
});

/** The present address of the article that had this one before, here or on the old website */
export const findMovedArticle = cache(async (path: string): Promise<string | null> => {
  const raw = unwrapData<Raw>(await apiGet('/website/blog-address', { tags: TAGS, revalidate: REVALIDATE, query: { path } }));
  const slug = str(raw?.slug);
  return slug ? `/blog/${slug}` : null;
});

/* -------------------------------- Gallery -------------------------------- */

export type GalleryItem = { id: string; title?: string; image: string; videoUrl?: string; category?: string };

export const getGallery = cache(async (): Promise<GalleryItem[]> => {
  const payload = await apiGet('/website/gallery', { tags: TAGS, revalidate: REVALIDATE });
  const data = (payload as { data?: unknown } | null)?.data ?? payload;
  return mapped(data, (r) => {
    const image = absoluteMediaUrl(str(r.image_url));
    if (!image) return null;
    const video = str(r.video_url);
    return {
      id: String(r.id),
      title: str(r.title),
      image,
      videoUrl: video && /^https:\/\//i.test(video) ? video : undefined,
      category: str(r.category),
    };
  });
});
