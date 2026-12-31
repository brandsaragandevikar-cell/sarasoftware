import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { prepareArticle } from '../src/lib/content/article.ts';
import { articleCount, pageForm } from '../src/lib/content/blog-pages.ts';
import { articleJsonLd, blogListJsonLd, pageTitle, relatedArticles } from '../src/lib/content/blog-seo.ts';
import { feedXml } from '../src/lib/content/feed.ts';
import { oldBlogAddress } from '../src/lib/content/old-blog.ts';

const SITE = 'https://site.example';
const post = {
  slug: 'gold-care',
  title: 'Gold & Silver <care>',
  excerpt: 'How to "clean" gold.',
  coverImage: 'https://api.example/uploads/website/card.webp',
  bannerImage: 'https://api.example/uploads/website/banner.webp',
  tags: ['gold'],
  categories: [{ name: 'Festivals & Culture', slug: 'festivals-and-culture' }],
  publishedAt: '2026-10-01T15:00:35.000Z',
  updatedAt: '2026-10-05T10:00:00.000Z',
};

describe('article text', () => {
  it('gives headings an address and lists the main ones', () => {
    const res = prepareArticle('<h2>What is <strong>Silver</strong>?</h2><p>one two</p><h3>925 &amp; more</h3><h2 id="own">What is Silver?</h2><h2>ચાંદી</h2>', 'https://api.example');
    assert.deepEqual(res.headings, [
      { id: 'what-is-silver-1', text: 'What is Silver?' },
      { id: 'own', text: 'What is Silver?' },
      { id: 'part-4', text: 'ચાંદી' },
    ]);
    assert.match(res.html, /<h2 id="what-is-silver-1">What is <strong>Silver<\/strong>\?<\/h2>/);
    assert.match(res.html, /<h3 id="925-and-more-2">/);
    assert.match(res.html, /<h2 id="own">/);
  });

  it('counts the words a reader sees', () => {
    assert.equal(prepareArticle('<p class="a b">one two</p><ul><li>three</li></ul><p>&nbsp;</p>', '').words, 3);
  });

  it('loads photos from the server, and only when they are needed', () => {
    assert.equal(
      prepareArticle('<img src="/uploads/website/a.webp" alt="A" width="8" height="6" />', 'https://api.example').html,
      '<img loading="lazy" decoding="async" src="https://api.example/uploads/website/a.webp" alt="A" width="8" height="6" />',
    );
  });
});

describe('RSS feed', () => {
  const xml = feedXml({ url: SITE, title: 'Shop & Blog', description: 'About <gold>', posts: [post, { ...post, slug: 'plain', excerpt: undefined, coverImage: undefined, categories: [], publishedAt: undefined }] });

  it('has full links, the date and safe text', () => {
    assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>\n<rss version="2\.0"/);
    assert.match(xml, /<title>Shop &amp; Blog<\/title>/);
    assert.match(xml, /<atom:link href="https:\/\/site\.example\/blog\/feed\.xml" rel="self" type="application\/rss\+xml"\/>/);
    assert.match(xml, /<title>Gold &amp; Silver &lt;care&gt;<\/title>/);
    assert.match(xml, /<link>https:\/\/site\.example\/blog\/gold-care<\/link>/);
    assert.match(xml, /<guid isPermaLink="true">https:\/\/site\.example\/blog\/gold-care<\/guid>/);
    assert.match(xml, /<pubDate>Thu, 01 Oct 2026 15:00:35 GMT<\/pubDate>/);
    assert.match(xml, /<category>Festivals &amp; Culture<\/category>/);
    assert.match(xml, /<media:content url="https:\/\/api\.example\/uploads\/website\/card\.webp" medium="image"\/>/);
    assert.equal(xml.match(/<item>/g)?.length, 2);
    assert.equal(xml.match(/<pubDate>/g)?.length, 1);
    assert.doesNotMatch(xml, /undefined/);
  });

  it('leaves out signs that XML does not know', () => {
    assert.match(feedXml({ url: SITE, title: 'A\u0000\u000bB', description: '', posts: [] }), /<title>AB<\/title>/);
  });
});

describe('data for Google', () => {
  it('describes an article completely', () => {
    const data = articleJsonLd({ url: SITE, siteName: 'SARA', post, words: 812 });
    assert.equal(data['@type'], 'BlogPosting');
    assert.deepEqual(data.image, [post.bannerImage, post.coverImage]);
    assert.equal(data.datePublished, post.publishedAt);
    assert.equal(data.dateModified, post.updatedAt);
    assert.equal(data.wordCount, 812);
    assert.equal(data.articleSection, 'Festivals & Culture');
    assert.deepEqual(data.author, { '@type': 'Organization', name: 'SARA', url: SITE });
    assert.deepEqual(data.publisher, { '@id': `${SITE}/#organization` });
    assert.equal(data.mainEntityOfPage, `${SITE}/blog/gold-care`);
    assert.deepEqual(articleJsonLd({ url: SITE, siteName: 'SARA', post: { ...post, author: 'Krushali' }, words: 0 }).author, { '@type': 'Person', name: 'Krushali' });
  });

  it('never says an article was changed before it was published', () => {
    const early = { ...post, updatedAt: '2026-09-01T00:00:00.000Z' };
    assert.equal(articleJsonLd({ url: SITE, siteName: 'SARA', post: early, words: 1 }).dateModified, post.publishedAt);
  });

  it('lists the articles of a page', () => {
    const data = blogListJsonLd({ url: SITE, path: '/blog', name: 'Blog', posts: [post] });
    assert.deepEqual(data.blogPost, [{ '@type': 'BlogPosting', headline: post.title, url: `${SITE}/blog/gold-care`, datePublished: post.publishedAt, image: post.coverImage }]);
  });

  it('does not repeat the name of the shop in a title', () => {
    assert.deepEqual(pageTitle('Silver Care | SARA Gandevikar'), { absolute: 'Silver Care | SARA Gandevikar' });
    assert.equal(pageTitle('Silver Care'), 'Silver Care');
  });
});

describe('addresses of the old blog', () => {
  const at = (address: string) => {
    const url = new URL(address, SITE);
    return oldBlogAddress(url.pathname, url.searchParams);
  };

  it('are looked up as they were', () => {
    assert.deepEqual(at('/blogs/Gold_and_Silver_Prices'), { path: '/blogs/Gold_and_Silver_Prices', name: 'Gold_and_Silver_Prices' });
    assert.deepEqual(at('/blogs/Sara,Chef,Sandwich,Competition,2025').path, '/blogs/Sara,Chef,Sandwich,Competition,2025');
    assert.deepEqual(at('/blogs/Sara%2CChef').path, '/blogs/Sara,Chef');
    assert.deepEqual(at('/blogs?journal_blog_post_id=54&page=1'), { path: '/blogs?journal_blog_post_id=54' });
    assert.deepEqual(at('/blogs/festive-jewellery/some-article'), { path: '/blogs/some-article', name: 'some-article' });
  });

  it('know the two categories that had only a number', () => {
    assert.deepEqual(at('/blogs?journal_blog_category_id=20'), { category: 'festivals-and-culture' });
    assert.deepEqual(at('/blogs?journal_blog_category_id=99'), {});
  });

  it('lead to the list for the list, and survive a broken address', () => {
    assert.deepEqual(at('/blogs'), {});
    assert.deepEqual(at('/blogs?page=2'), {});
    assert.deepEqual(oldBlogAddress('/blogs/%E0%A4%A', new URLSearchParams()), {});
  });
});

describe('more articles', () => {
  const other = (slug: string, tags: string[], category?: string) => ({ slug, tags, categories: category ? [{ name: category, slug: category }] : [] });

  it('shows the articles that share the most categories and tags, then the newest', () => {
    const newestFirst = [other('new', []), other('self', ['Gold']), other('tag', ['gold']), other('both', ['Gold'], 'care'), other('category', [], 'care'), other('old', [])];
    assert.deepEqual(relatedArticles(other('self', ['Gold'], 'care'), newestFirst).map((p) => p.slug), ['both', 'category', 'tag']);
    assert.deepEqual(relatedArticles(other('self', ['Rings']), newestFirst).map((p) => p.slug), ['new', 'tag', 'both']);
  });
});

describe('pages of the blog', () => {
  it('says which articles are shown and how many there are', () => {
    assert.equal(articleCount({ page: 1, limit: 12, total: 36 }), 'Showing 1–12 of 36 articles');
    assert.equal(articleCount({ page: 3, limit: 12, total: 30 }), 'Showing 25–30 of 30 articles');
    assert.equal(articleCount({ page: 9, limit: 12, total: 1200 }), 'Showing 97–108 of 1,200 articles');
    assert.equal(articleCount({ page: 4, limit: 12, total: 37 }), 'Showing 37 of 37 articles');
  });

  it('gives only the total when all articles are on one page', () => {
    assert.equal(articleCount({ page: 1, limit: 12, total: 5 }), '5 articles');
    assert.equal(articleCount({ page: 1, limit: 12, total: 1 }), '1 article');
  });

  it('keeps the chosen tag when a visitor types a page number', () => {
    assert.deepEqual(pageForm('/blog'), { action: '/blog', fields: [] });
    assert.deepEqual(pageForm('/blog?tag=gold+%26+silver'), { action: '/blog', fields: [['tag', 'gold & silver']] });
    assert.deepEqual(pageForm('/blog/category/festive'), { action: '/blog/category/festive', fields: [] });
  });
});
