/**
 * Step 1 of 2: makes the old blog articles ready for the new website.
 *
 *   node scripts/import-blogs/prepare.mjs "<folder with the downloaded blogs>"
 *
 * Reads the list docs/12-blog/old-articles.json and the public pages and photos of the old website (kept in
 * <folder>/prepared, so a second run is quick) and writes <folder>/prepared/articles.json and /photos. Nothing is
 * sent anywhere. Corrections by hand: corrections.json. Look at <folder>/prepared/check.html before step 2, load.mjs.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { convert, plainTitle, postContent } from './convert.mjs';

const OLD_SITE = 'https://saragandevikaronline.com';
/** Address of each category on the old website, in the order of old-articles.json */
const CATEGORY_SLUGS = [
  'shopping', 'jewellery-vadodara', 'branding', 'business-legacy-sara-gandevikar-jewellers', 'csr-social-responsibility-vadodara', 'gold-silver-jewellery-vadodara',
  'vadodara-business-brand', 'family-jewellery-business-vadodara', 'luxury-jewellery-lifestyle-vadodara', 'community-welfare-vadodara', 'art-culture-vadodara',
  'sara-gandevikar-jewellers-brand-story', 'jewellery-heritage-culture', 'festive-jewellery', 'festivals-and-culture', 'silver-jewellery',
];

const folder = process.argv[2];
if (!folder || !existsSync(folder)) {
  console.error('Usage: node scripts/import-blogs/prepare.mjs "<folder with the downloaded blogs>"');
  process.exit(1);
}
const here = import.meta.dirname;
const out = path.join(folder, 'prepared');
const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const { articles: old, categories } = await json(path.join(here, '../../../docs/12-blog/old-articles.json'));
const corrections = await json(path.join(here, 'corrections.json'));
await rm(path.join(out, 'photos'), { recursive: true, force: true });
for (const dir of ['pages', 'originals', 'photos']) await mkdir(path.join(out, dir), { recursive: true });

/** A page or photo of the old website, from the disk when it is there already; null when the website does not have it */
async function get(url, file) {
  const saved = path.join(out, file);
  if (existsSync(saved)) return readFile(saved).then((data) => (data.length ? data : null));
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) {
    await writeFile(saved, '');
    return null;
  }
  const data = Buffer.from(await res.arrayBuffer());
  await writeFile(saved, data);
  return data;
}
const photoFile = async (url, name) => {
  // Some originals are 6000 pixels wide: work with a smaller copy
  const small = path.join(out, 'originals', `${name}.webp`);
  if (existsSync(small)) return readFile(small);
  const data = url.startsWith('data:') ? Buffer.from(url.slice(url.indexOf(',') + 1), 'base64') : await get(encodeURI(decodeURI(url)), `originals/${name}`);
  if (!data) return null;
  const copy = await sharp(data).rotate().resize({ width: 3000, height: 3000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 95 }).toBuffer().catch(() => null);
  if (copy) await writeFile(small, copy);
  return copy;
};

/** The uncut picture behind a banner that the old website made smaller */
async function uncut(banner, nr) {
  const base = banner.replace('/image/cache/', '/image/').replace(/-2280x600w?\.\w+$/, '');
  for (const [i, type] of ['jpg', 'png', 'jpeg', 'JPG', 'PNG', 'JPEG', 'webp'].entries()) {
    const file = await photoFile(`${base}.${type}`, `uncut-${nr}-${i}`).catch(() => null);
    if (file) return file;
  }
  return null;
}

/**
 * Cuts a picture to the given shape. `place`: what to keep, from 0 (top or left) to 1 (bottom or right), or "whole":
 * the picture stays complete, on a soft background made of itself.
 */
async function cut(data, { width, height }, shape, maxWidth, place = 0.5, name) {
  const file = path.join(out, 'photos', name);
  if (place === 'whole') {
    const size = { width: maxWidth, height: Math.round(maxWidth / shape) };
    const back = await sharp(data).resize({ ...size, fit: 'cover' }).blur(40).modulate({ brightness: 0.8 }).toBuffer();
    const front = await sharp(data).resize({ ...size, fit: 'inside' }).toBuffer();
    return sharp(back).composite([{ input: front }]).webp({ quality: 92 }).toFile(file);
  }
  const box = { width: Math.min(width, Math.round(height * shape)), height: Math.min(height, Math.round(width / shape)) };
  return sharp(data)
    .extract({ ...box, left: Math.round((width - box.width) * place), top: Math.round((height - box.height) * place) })
    .resize({ width: maxWidth, withoutEnlargement: true })
    .webp({ quality: 92 })
    .toFile(file);
}

/** Where links of the old texts go now; null keeps the words without a link */
function linkFor(newSlugs) {
  return (href) => {
    const url = new URL(href, OLD_SITE);
    if (!/(^|\.)saragandevikaronline\.com$/.test(url.hostname)) return href.replace(/[?&](igsh|utm_\w+|fbclid)=[^&#]*/g, '');
    const article = newSlugs.get(decodeURIComponent(url.pathname + url.search));
    if (article) return `/blog/${article}`;
    if (url.pathname === '/about_us') return '/about';
    // Jewellery categories have other addresses on the new website
    if (url.search.includes('route=product')) return '/collections';
    return url.pathname === '/' ? '/' : null;
  };
}

const slugOf = (a) => corrections[a.nr]?.slug ?? a.old_url.split('/blogs/')[1];
const oldPath = (a) => decodeURIComponent(a.old_url.slice(OLD_SITE.length));
const newLink = linkFor(new Map(old.map((a) => [oldPath(a), slugOf(a)])));

async function prepare(a) {
  const fix = corrections[a.nr] ?? {};
  const page = (await get(a.old_url, `pages/${a.nr}.html`))?.toString('utf8');
  if (!page) throw new Error(`Article ${a.nr}: the page could not be loaded`);
  const title = fix.title ?? plainTitle(a.title);
  const text = convert(postContent(page), { title, link: newLink, replace: fix.replace, levels: fix.levels, flat: fix.flat, noNumbers: fix.noNumbers });
  const problems = text.links.filter((href) => newLink(href) === null).map((href) => `link without a page on the new website: ${href}`);

  let html = text.html;
  for (const [i, photo] of text.photos.entries()) {
    const data = await photoFile(photo.src, `${a.nr}-${i}`);
    const alt = fix.photos?.[i];
    if (!data || alt === null) {
      if (!data) problems.push(`photo ${i + 1} is not on the old website any more: ${photo.src.slice(0, 120)}`);
      html = html.replace(new RegExp(`<img src="photo:${i}"[^>]*>`), '');
      continue;
    }
    const name = `${slugOf(a)}-${i + 1}.webp`;
    await sharp(data).resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 92 }).toFile(path.join(out, 'photos', name));
    html = html.replace(`src="photo:${i}"`, `src="photo:${name}"`);
    if (alt) html = html.replace(new RegExp(`(src="photo:${name}") alt="[^"]*"`), (_, src) => `${src} alt="${alt.replace(/"/g, '&quot;')}"`);
  }

  const source = a.banner && ((await uncut(a.banner, a.nr)) ?? (await photoFile(a.banner, `banner-${a.nr}`)));
  if (!source) throw new Error(`Article ${a.nr}: no banner`);
  const info = await sharp(source).metadata();
  await cut(source, info, 1200 / 630, 1200, fix.card, `${slugOf(a)}-card.webp`);
  // Wide pictures stay whole, others become a strip like on the old website
  await cut(source, info, Math.min(info.width / info.height >= 2.4 ? info.width / info.height : 3.8, 3.8), 2280, fix.banner, `${slugOf(a)}-banner.webp`);

  const slug = slugOf(a);
  const words = html.replace(/<[^>]*>/g, ' ').split(/\s+/).length;
  return {
    article: {
      title,
      slug,
      excerpt: (fix.excerpt ?? a.seo_description).replace(/\s+/g, ' ').trim(),
      content: html,
      content_format: 'RICH',
      author: a.author === 'Krushali' ? a.author : '',
      categories: a.categories.map((name) => CATEGORY_SLUGS[categories.indexOf(name)]),
      tags: fix.tags,
      focus_keyword: fix.focus,
      seo_title: fix.seo_title ?? '',
      published_at: a.date,
      status: 'DRAFT',
      old_addresses: [oldPath(a)],
      cover_image: `photo:${slug}-card.webp`,
      banner_image: `photo:${slug}-banner.webp`,
    },
    report: { nr: a.nr, words, photos: text.photos.length, source: `${info.width}x${info.height}`, problems },
  };
}

const results = [];
const queue = [...old];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let a = queue.shift(); a; a = queue.shift()) results.push(await prepare(a));
}));
results.sort((x, y) => x.report.nr - y.report.nr);

const data = { categories: categories.map((name, i) => ({ name, slug: CATEGORY_SLUGS[i], sort_order: i + 1 })), articles: results.map((r) => r.article) };
await writeFile(path.join(out, 'articles.json'), JSON.stringify(data, null, 1));
const picture = (src) => `<img src="${src.replace('photo:', 'photos/')}">`;
await writeFile(path.join(out, 'check.html'), `<!doctype html><meta charset="utf-8"><title>Old blog articles</title><style>body{font:15px/1.5 system-ui;max-width:52rem;margin:2rem auto}img{max-width:24rem;max-height:16rem;display:block;margin:.5rem 0}article{border-top:3px solid #662d91;padding:1rem 0}small{color:#666}</style>${results
  .map(({ article: a, report: r }) => `<article><small>${r.nr} · ${a.published_at} · /blog/${a.slug} · ${r.words} words · ${a.tags.join(', ')} · ${r.problems.join('; ')}</small><h1>${a.title}</h1><p><i>${a.excerpt}</i></p>${picture(a.cover_image)}${picture(a.banner_image)}${a.content.replaceAll('src="photo:', 'src="photos/')}</article>`)
  .join('')}`);
for (const { article: a, report: r } of results) console.log(`${String(r.nr).padStart(2)} ${a.published_at} /blog/${a.slug} (${r.words} words, ${r.photos} photos, picture ${r.source})${r.problems.map((p) => `\n   ! ${p}`).join('')}`);
console.log(`\n${results.length} articles, ${data.categories.length} categories. Look at ${path.join(out, 'check.html')}`);
