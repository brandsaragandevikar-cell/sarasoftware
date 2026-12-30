# Blog in the CMS: implementation plan

> For whoever carries this out: work task by task, tests first (`superpowers:executing-plans`).

**Goal:** Staff write, check and publish blog articles in CMS > Website > Blog; the website shows them ready for Google;
the 36 old articles can be imported as drafts.

**Architecture:** The existing blog table, API and pages are extended. The server is the only place that cleans HTML and
CSS. The website turns the clean article into a page. The CMS gets its own list and article page instead of the general form.

**Tech stack:** NestJS, Prisma, `sanitize-html`, `postcss`; Next 15; React 19, Tiptap 3, CodeMirror 6, `react-hook-form`, `zod`.

**Spec:** `docs/12-blog/design.md`. Data of the old articles: `docs/12-blog/old-articles.json`.

## Global constraints

- Prices, bills, GST, stock, products, users, mobile app and WhatsApp app do not change.
- Database: only additions. API: nothing is renamed or removed.
- Existing plain articles (`content_format = TEXT`) look exactly as before.
- A test never uses `saraappbackend/.env`, port 3000, 5173 or 5174. Test database 127.0.0.1:54329, server 3100, CMS 4173,
  website 4174.
- Passwords are never printed or written down. `git add` with file names, never `-A`.
- Nothing is pushed, put live or imported into the live system without the owner's yes.
- New libraries: only `sanitize-html`, `postcss` (server), Tiptap, CodeMirror (CMS). The editors load only on the article page.
- Texts for staff in plain English. A login still lasts 60 minutes.

## Review focus

1. Text pasted from Word with hidden code, photos inside the text and a second title: only clean text and headings stay.
2. The login ends while someone writes: nothing is lost, the save is finished after the password.
3. CSS that aims at `body`, `header` or the whole page, or uses the name of an animation of the website.
4. A title only in Gujarati: no address can be made from it; the CMS asks for one instead of failing.
5. The address of a live article changes, and changes back: no endless forwarding.

## Task 1: Database

Files: `saraappbackend/prisma/schema.prisma`, new `prisma/migrations/20261229120000_blog_cms/migration.sql`.

- `enum WebsiteBlogFormat { TEXT RICH HTML }`
- `WebsiteBlogCategory`: `id`, `name` unique, `slug` unique, `description?`, `sort_order` 0, times.
- `WebsiteBlogPost` + `banner_image?`, `content_format` `TEXT`, `content_css?`, `old_addresses String[]` `[]`, `focus_keyword?`,
  `categories` (relation `BlogPostCategories`).
- Row security on for both new tables, as in `20261219120000_pricing_engine`.

Check: `prisma migrate deploy` on an empty test database, then `prisma migrate diff` against the schema says no difference.

## Task 2: Cleaning

Files: new `src/website/blog-html.ts`, `blog-html.spec.ts`.

```ts
type CleanResult = { html: string; css: string; removed: string[] }
cleanArticle(input: { format: 'RICH' | 'HTML'; html: string; css?: string | null }): CleanResult
scopeCss(css: string, scope: string): string            // scope: '.blog-own-1a2b3c4d'
```

Tests (name: assertion):
- removes scripts, `onclick`, `javascript:` links, forms and frames, and names them in `removed`.
- keeps headings, lists, tables, quotes, links, photos with alt, width, height; `h1` becomes `h2`.
- RICH drops Word code (`<o:p>`, `MsoNormal`, `span`, `font`) without a message; keeps only `text-align` in `style`.
- photos: `/uploads/website/a.webp` stays; a full link to our own `/uploads/website/` loses the host; others are removed and named.
- HTML moves `<style>` from the text into the CSS; keeps `class`, `id`.
- CSS: `@import`, `@font-face`, `position: fixed`, outside `url()` removed and named; escapes such as `u\72l(` do not get through;
  a mistake in the CSS gives a message with the line.
- `scopeCss`: `h2, .a` gets the scope on both; `body`, `html`, `:root` become the scope; rules in `@media` too; steps of
  `@keyframes` stay, the name of the animation gets the scope; `</style` cannot close the tag.

## Task 3: Server API

Files: `website-content.service.ts`, `dto/website-content.dto.ts`, `website-admin.controller.ts`, `website-public.controller.ts`, their specs.

- Resource `blog-categories` in `WEBSITE_RESOURCES` (address from the name; list with number of articles).
- DTO of articles + `banner_image`, `content_format`, `content_css`, `category_ids`, `old_addresses`, `focus_keyword`;
  content up to 200,000 letters.
- Create and update clean RICH and HTML; the answer has `removed`. TEXT is saved as it is.
- `published_at` as a day = midnight in India; the same day again keeps the exact time.
- A changed address of an article that was live goes into `old_addresses`; an address in use again is taken out.
- A title without Latin letters and no address: "Please write a web address in English letters, for example gold-care-tips".
- `POST /api/admin/website/blog/preview` -> `{ html, css, removed }`.
- `GET /api/website/blog?category=`; list + `categories`, `updated_at`, `banner_image`.
- `GET /api/website/blog/:slug` cleans again, limits the CSS, leaves out `old_addresses` and `focus_keyword`.
- `GET /api/website/blog-categories`: only categories with a live article. `GET /api/website/blog-address?path=` -> `{ slug }` or 404.

## Task 4: Website

Files: new `src/lib/content/article.ts`, `src/lib/content/feed.ts`, `src/app/blog/feed.xml/route.ts`,
`src/app/blog/category/[slug]/page.tsx`, `src/app/blogs/[[...path]]/route.ts`, `src/components/blog/*`; changed
`lib/api/website.ts`, `lib/seo/metadata.ts`, `app/blog/*`, `app/sitemap.ts`, `next.config.ts`, `globals.css`; new `tests/blog.test.ts`.

- `prepareArticle(html, origin)` -> `{ html, headings: { id, text }[], words }`: photos get the full link and load late, headings an `id`.
- `feedXml(site, posts)`: valid RSS 2.0, special letters escaped, full links, `pubDate`, categories, photo.
- `articleJsonLd(...)`: `BlogPosting` as in design section 10.
- Old address -> 308 to the article; unknown -> 307 to `/blog`; `/blogs?journal_blog_category_id=20` -> its category.
- A title that already names the shop does not get the name twice.

## Task 5: CMS list, categories, login

Files: new `src/store/loginStore.ts`, `src/components/SignInAgain.tsx`, `src/pages/website/blog/{BlogList,CategoriesDialog}.tsx`;
changed `websiteApi.ts`, `WebsiteContent.tsx`, `App.tsx`, `websiteConfig.ts`; new `e2e/blog.spec.ts`.

- `websiteApi` on 401: `askLogin(): Promise<string | null>`, then the same request once more. Only the password is asked, for the same person.
- The tab of Website is in the address (`/website?tab=blog`).

## Task 6: CMS article page

Files: new `src/pages/BlogArticle.tsx`, `src/pages/website/blog/{RichEditor,CodeEditor,Preview,SeoCheck}.tsx`,
`src/pages/website/blog/{article,seo,backup}.ts`; route `/website/blog/:id` (`new` for a new one); `tests/blog.test.ts`.

- `seoChecks(article)` -> `{ ok, text }[]`; `textToHtml(text)`; `backup` keeps unsaved text in `localStorage`.
- Browser tests: write, preview, publish, change, hide, delete; HTML & CSS with something unsafe; paste from Word; categories;
  leaving; safety copy; login ends while saving; Gujarati title.

## Task 7: Import

Files: new `saraappbackend/scripts/import-blogs/{prepare,load}.mjs`, `convert.mjs`, `convert.test.mjs` (as spec in `src/website`).

- `prepare`: reads the folder and the public old website, writes articles and photos into `Website Blogs Download/prepared` (not in Git).
- `load`: starts the server's own services without a web address, uploads photos, creates drafts; skips existing addresses;
  names the database first and stops unless `--yes` is given.
- Test database: 36 drafts, 16 categories, all photos; a second run adds 0.

## Task 8: All checks, screens, review

Unit tests, lint and builds of the three programs, browser tests, screens in light, dark and phone width; the website with
imported articles; own review against design and this plan; `docs/12-blog/result.md`.
