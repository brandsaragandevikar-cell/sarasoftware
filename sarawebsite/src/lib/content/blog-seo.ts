/** What Google reads about the blog (schema.org). */
type Post = {
  slug: string;
  title: string;
  excerpt?: string;
  coverImage?: string;
  bannerImage?: string;
  author?: string;
  tags: string[];
  categories: { name: string }[];
  publishedAt?: string;
  updatedAt?: string;
};

export function articleJsonLd({ url, siteName, post, words }: { url: string; siteName: string; post: Post; words: number }) {
  const images = [post.bannerImage, post.coverImage].filter((i): i is string => Boolean(i));
  const { publishedAt, updatedAt } = post;
  // An article that was written before its day would otherwise be "changed" before it was published
  const modified = publishedAt && updatedAt && updatedAt < publishedAt ? publishedAt : updatedAt;
  const link = `${url}/blog/${post.slug}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    url: link,
    mainEntityOfPage: link,
    inLanguage: 'en-IN',
    ...(post.excerpt ? { description: post.excerpt } : {}),
    ...(images.length ? { image: images } : {}),
    ...(publishedAt ? { datePublished: publishedAt } : {}),
    ...(modified ? { dateModified: modified } : {}),
    author: post.author ? { '@type': 'Person', name: post.author } : { '@type': 'Organization', name: siteName, url },
    publisher: { '@id': `${url}/#organization` },
    ...(post.categories.length ? { articleSection: post.categories.map((c) => c.name).join(', ') } : {}),
    ...(post.tags.length ? { keywords: post.tags.join(', ') } : {}),
    ...(words ? { wordCount: words } : {}),
  };
}

export function blogListJsonLd({ url, path, name, posts }: { url: string; path: string; name: string; posts: Post[] }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name,
    url: url + path,
    publisher: { '@id': `${url}/#organization` },
    blogPost: posts.map((post) => ({
      '@type': 'BlogPosting',
      headline: post.title,
      url: `${url}/blog/${post.slug}`,
      ...(post.publishedAt ? { datePublished: post.publishedAt } : {}),
      ...(post.coverImage ? { image: post.coverImage } : {}),
    })),
  };
}

/** The layout adds the name of the shop to every title; one that names it already stays as it is. */
export function pageTitle(title: string): string | { absolute: string } {
  return /sara\s+gandevikar/i.test(title) ? { absolute: title } : title;
}

type Topic = { slug: string; tags: string[]; categories: { slug: string }[] };

/** Articles on the same subject first (a category counts more than a tag), then the newest. `posts` are newest first. */
export function relatedArticles<T extends Topic>(post: Topic, posts: T[], count = 3): T[] {
  const tags = new Set(post.tags.map((t) => t.toLowerCase()));
  const categories = new Set(post.categories.map((c) => c.slug));
  const shared = (p: T) => 2 * p.categories.filter((c) => categories.has(c.slug)).length + p.tags.filter((t) => tags.has(t.toLowerCase())).length;
  return posts
    .filter((p) => p.slug !== post.slug)
    .map((p) => ({ p, score: shared(p) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map(({ p }) => p);
}
