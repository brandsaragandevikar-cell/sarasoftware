/** Categories of the old website that had a number instead of a name in their address */
const OLD_CATEGORIES: Record<string, string> = { '20': 'festivals-and-culture', '21': 'silver-jewellery' };

/**
 * Reads an address of the blog on the old website (saragandevikaronline.com/blogs...).
 * `path`: ask the backend which article had it. `name`: it may also be the name of a category. Nothing: show the list.
 */
export function oldBlogAddress(pathname: string, query: URLSearchParams): { path?: string; name?: string; category?: string } {
  const id = query.get('journal_blog_post_id');
  if (id && /^\d+$/.test(id)) return { path: `/blogs?journal_blog_post_id=${id}` };
  const category = OLD_CATEGORIES[query.get('journal_blog_category_id') ?? ''];
  if (category) return { category };
  const last = pathname.split('/').filter(Boolean).slice(1).pop();
  if (!last) return {};
  try {
    const name = decodeURIComponent(last);
    return { path: `/blogs/${name}`, name };
  } catch {
    return {};
  }
}
