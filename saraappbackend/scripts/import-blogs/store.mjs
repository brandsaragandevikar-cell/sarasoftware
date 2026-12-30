/**
 * Stores the prepared articles with the server's own services, so they are checked and cleaned like articles from
 * the CMS. Articles and categories that are there already are left alone: running it again adds only what is missing.
 */
export async function storeArticles({ content, media }, data, readPhoto, log = () => {}) {
  if (data.articles.some((a) => a.status !== 'DRAFT')) throw new Error('Old articles are only stored as drafts');
  const count = { articles: 0, categories: 0, photos: 0, skipped: 0 };

  const categoryIds = new Map((await content.list('blog-categories')).map((c) => [c.slug, c.id]));
  for (const category of data.categories) {
    if (categoryIds.has(category.slug)) continue;
    categoryIds.set(category.slug, (await content.create('blog-categories', category)).id);
    count.categories += 1;
  }

  const taken = new Set((await content.list('blog')).flatMap((a) => [`/blog/${a.slug}`, ...(a.old_addresses ?? [])]));
  for (const { categories, ...article } of data.articles) {
    if (taken.has(`/blog/${article.slug}`) || article.old_addresses.some((address) => taken.has(address))) {
      count.skipped += 1;
      log(`there already: ${article.slug}`);
      continue;
    }
    const names = [...new Set([article.cover_image, article.banner_image, ...article.content.matchAll(/src="(photo:[^"]+)"/g)].map((x) => (Array.isArray(x) ? x[1] : x)))];
    const saved = new Map(
      await Promise.all(
        names.map(async (name) => {
          const buffer = await readPhoto(name.slice('photo:'.length));
          return [name, await media.saveImage({ buffer, size: buffer.length, mimetype: 'image/webp', originalname: name.slice('photo:'.length) })];
        }),
      ),
    );
    count.photos += saved.size;
    const { removed } = await content.create('blog', {
      ...article,
      category_ids: categories.map((slug) => categoryIds.get(slug)),
      cover_image: saved.get(article.cover_image).url,
      banner_image: saved.get(article.banner_image).url,
      content: article.content.replace(/src="(photo:[^"]+)"( alt="[^"]*")?/g, (_, name, alt = '') => {
        const { url, width, height } = saved.get(name);
        // Like photos that staff add in the CMS (shownSize): never higher than most of a screen
        const scale = Math.min(1, 800 / width, 560 / height);
        return `src="${url}"${alt} width="${Math.round(width * scale)}" height="${Math.round(height * scale)}"`;
      }),
    });
    if (removed?.length) throw new Error(`${article.slug}: the server removed ${removed.join(', ')}`);
    count.articles += 1;
    log(`stored: ${article.slug} (${saved.size} photos)`);
  }
  return count;
}
