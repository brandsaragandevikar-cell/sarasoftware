export type FeedPost = {
  slug: string;
  title: string;
  excerpt?: string;
  coverImage?: string;
  author?: string;
  publishedAt?: string;
  categories: { name: string }[];
};

const xml = (text: string) =>
  text
    // Control signs are not allowed in XML, not even escaped
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** The newest articles as RSS 2.0, for feed readers and Google. */
export function feedXml({ url, title, description, posts }: { url: string; title: string; description: string; posts: FeedPost[] }): string {
  const items = posts.map((post) => {
    const link = xml(`${url}/blog/${post.slug}`);
    const date = post.publishedAt ? new Date(post.publishedAt) : undefined;
    return [
      '<item>',
      `<title>${xml(post.title)}</title>`,
      `<link>${link}</link>`,
      `<guid isPermaLink="true">${link}</guid>`,
      ...(date && !Number.isNaN(date.getTime()) ? [`<pubDate>${date.toUTCString()}</pubDate>`] : []),
      ...(post.author ? [`<dc:creator>${xml(post.author)}</dc:creator>`] : []),
      ...post.categories.map((c) => `<category>${xml(c.name)}</category>`),
      ...(post.excerpt ? [`<description>${xml(post.excerpt)}</description>`] : []),
      ...(post.coverImage ? [`<media:content url="${xml(post.coverImage)}" medium="image"/>`] : []),
      '</item>',
    ].join('\n');
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:media="http://search.yahoo.com/mrss/">',
    '<channel>',
    `<title>${xml(title)}</title>`,
    `<link>${xml(`${url}/blog`)}</link>`,
    `<description>${xml(description)}</description>`,
    '<language>en-in</language>',
    `<atom:link href="${xml(`${url}/blog/feed.xml`)}" rel="self" type="application/rss+xml"/>`,
    ...items,
    '</channel>',
    '</rss>',
    '',
  ].join('\n');
}
