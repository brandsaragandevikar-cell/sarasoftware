# Blog in the CMS: design

Status: approved by the owner on 29 December 2026, with the RSS feed and the Google part (section 10) added the same day.
Branch: `feat/blog-cms`, built on `feat/frontend-foundation`.

## 1. What and why

Staff write and publish jewellery articles in the CMS without a programmer. The 36 articles of the old website
(saragandevikaronline.com) move over with their text, photos, dates and links, so visitors and Google still find them.

The blog exists today in a basic form: one plain text box, one photo, tags, a date, SEO texts, Draft / Active.
This work extends it. It does not start a second blog.

## 2. The owner's points

| Requirement | Today | After this work |
|---|---|---|
| Title | yes | same |
| Web address, no spaces | yes, made from the title | is filled in while typing the title; spaces become dashes; the full address is shown |
| Short description, 1-2 sentences | yes, up to 500 letters | same, with a letter counter (160 is good for Google) |
| Categories, more can be added later | no | own category list; an article can have several |
| Tags, comma separated | yes | same |
| Date picker | yes | same (day, month, year) |
| Time text and place | no | left out: these belong to events, not to articles. An event article names them in its text |
| Main card image | yes ("Cover image") | same field, new name "Card image" |
| Top banner image | no, the card image is used | own field; without a banner the card image is shown as today |
| Main content with HTML and CSS | plain text only | visual editor, or HTML & CSS for one article |

Points that were missing in the list and are part of this design:

- **Draft, preview, publish on a date.** A preview shows the article in computer and phone width before it goes live.
- **Google title and description** (exist already, stay).
- **Author** (exists already, stays). Empty means the shop is the author.
- **Text for photos** (alt text), for blind visitors and Google Images.
- **Old links keep working**, see 6.
- **Unsafe code is removed**, see 5.
- **Leaving with unsaved text** asks first. While someone writes, a safety copy stays in the browser: after a closed
  window or a power cut the CMS offers it again.
- **The login ends after 60 minutes.** The live CMS then only says "Unauthorized". In Website a small window asks for
  the password again, keeps the text and finishes the saving. The 60 minutes stay as they are.

## 3. Screens in the CMS

Website > Blog. The other tabs of Website do not change.

**List:** photo, title, categories, date, state (Live, Draft, Hidden, "Starts 5 Jan"), search, filter by category and
state. Buttons: view, hide/show, edit, delete.

**Article:** a full page, not a small window, in four parts:

1. Basic information: title, web address, short description, categories, tags, author.
2. Photos: card image (1200 x 630) and top banner (2280 x 600, the shape of the old banners).
3. Content: *Visual editor* or *HTML & CSS*.
4. Publishing: state, date, Google title and description.

At the bottom: Preview, Save, Cancel.

**Visual editor:** headings, bold, italic, underline, lists, quote, link, photo with alt text, table, left/centre/right,
line, undo. Text pasted from Word or a web page keeps headings, lists and links; Word's hidden code is dropped.

**HTML & CSS:** two code boxes with colours and line numbers. Changing an article from HTML & CSS to the visual editor
can lose special design, so the CMS asks first.

**Categories:** a small window to add, rename, sort and delete. Deleting a category never deletes an article.

The same people as today can edit: super admin, admin, product manager.

## 4. Website

- `/blog`: cards as today, plus category buttons. A category without a live article is not shown.
- `/blog/category/<name>`: one page per category, also in the sitemap.
- `/blog/<address>`: the banner in full width, never cropped; then title, date, author, categories, content, tags and
  "More articles" (same category first).
- Articles written before this work look exactly as now.
- An article with a future date appears at midnight in India (today at 5:30 am), after at most 5 minutes.

## 5. Safety of HTML and CSS

One function on the server cleans the content when it is saved and again when the website asks for it.

- Removed: scripts, `on...` attributes, forms, frames, `javascript:` links, photos from other websites (the website
  blocks those already).
- CSS works only inside its own article. It cannot change the menu, the footer or other articles. `@import`, fixed
  positions and files from other websites are removed.
- A second main heading (`h1`) becomes `h2`; Google expects one per page.
- The CMS says what was removed. The preview shows the cleaned article in a closed frame without scripts.

## 6. The 36 old articles

Source: the owner's folder `Website Blogs Download` (Word files, photos, link list), completed from the public old
website. `old-articles.json` holds the collected details.

| Detail | Source | Found |
|---|---|---|
| Text | folder; headings and lists from the old page, the words were compared (93-100 % the same) | 36 of 36 |
| Photos in the text | folder (larger than on the old website) | all |
| Banner | old website in 2280 x 600 (the folder has 1140 x 300, for 33 articles) | 36 of 36 |
| Card image | the uncut original photo on the old website, brought to 1200 x 630 | 36 of 36 |
| Date with year | feed of the old blog | 36 of 36 |
| Categories | old website | 16 names, 6 articles have one |
| Google description | old website | 28 of 36 |
| Short description | the first 1-2 sentences of the article | 36 of 36 |

- **All come in as drafts.** Nothing is visible until somebody makes an article Active.
- **Not taken over:** comments (spam with casino links), view counts, "Posted by" lines.
- **Addresses:** 23 stay as they are. 13 have capitals, commas, `_` or only a number and get a clean one
  (`Gold_and_Silver_Prices` becomes `gold-and-silver-prices`).
- **Every old link forwards to its new article** for good (`/blogs/...` and `/blogs?journal_blog_post_id=54`). This
  works from the day the domain saragandevikaronline.com points to the new website, for articles that are Active.
  When the address of a live article is changed later, the old address forwards too.
- Links between old articles lead to the new ones. Links to old product and category pages stay and are listed in the
  result for the owner to check.
- The old website cut some banners badly (words and a head are missing at the edge). These are visible in the drafts;
  staff can choose a better banner before publishing.
- Banners and originals are fetched while the old website is still online, so before the domain moves.
- The import can run again: an article that exists is skipped, never overwritten.
- It is tried on a throwaway database first. **It runs on the live system only after the owner's separate yes.**
- The folder (257 MB) is not added to Git.

## 7. Technical decisions

| Choice | Decision | Why, and what was not chosen |
|---|---|---|
| Visual editor | Tiptap 3 (MIT, React 19) | Free, own buttons in the CMS style, clean HTML. TinyMCE and CKEditor need a paid or GPL licence; Quill has weak tables |
| Code boxes | CodeMirror 6 | Small; loaded only for HTML & CSS articles |
| Cleaning | `sanitize-html` and `postcss` on the server | One place for all; cleaning only in the browser can be bypassed |
| Form | `react-hook-form`, `zod`, `sonner`, `dayjs` | Already there since stage 1 |
| Date | The date field in use now | No screen needs `react-datepicker` |
| Not used | `react-markdown` | HTML is wanted, and two content formats would solve the same problem |

Own CSS limited to its article was chosen over a frame on the website (bad for Google and for the height on phones)
and over CSS without limits (one wrong line could break the whole website).

**Database, only additions:** table `WebsiteBlogCategory` and its link to articles; on the article `banner_image`,
`content_format` (`TEXT` for all existing ones, `RICH`, `HTML`), `content_css`, `old_addresses`, `focus_keyword`. Row security is on for
the new tables. The server of today keeps working with the new columns, so going back is possible.

**API:** the existing `/api/admin/website/blog` and `/api/website/blog` get the new fields; nothing is renamed or
removed. New: categories, preview, and finding an article by its old address.

## 8. What does not change

Prices, bills, GST, stock, products, users, the other Website tabs, the mobile app and the WhatsApp app.
The server goes live before the website and the CMS, because both ask it for the new fields.

## 9. Not included

Comments, view counts, videos inside an article (a link works), several languages per article, automatic translation,
a history of versions. Each can be added later.

## 10. Google and RSS

What the website has already: page titles, addresses for Google (canonical), sitemap, breadcrumbs, shop data.

Added for the blog:

- **RSS feed** at `/blog/feed.xml` with the newest 50 articles, a link on the blog page, and the address of the old feed
  forwards to it.
- **Category pages** with their own title and an own introduction text (new field in the category window).
- **Complete article data for Google** (`BlogPosting`): photo, dates, author, publisher, category, number of words.
- **"In this article"**: jump links to the headings of a long article.
- **Links between articles** of the same category.
- **Sitemap** with category pages, photos and the true date of the last change. Pages without a known date no longer
  claim "changed now", because Google ignores dates that are always new.
- **Faster and steadier pages:** photos in the text have a fixed size and load when they are needed.
- **SEO check in the CMS:** the writer enters the main search words and sees in green or yellow: title length, search
  words in title, address, first paragraph and description, length of the text, headings, text for photos, link to an
  own page. Next to it a preview of the Google result. The check advises; it never blocks saving.

Not done, on purpose: hidden keywords, bought links, invented reviews or stars. Google punishes these.

**Order of going live:** as long as the old website shows the same 36 articles, Google sees them twice. So the imported
articles become Active when the domain moves to the new website, not before.

## 11. How it is checked

- Every part gets a test that fails first. Tests use the throwaway database, never the live one.
- Cleaning: a list of attack examples, and CSS that tries to leave its article.
- Browser tests: write, preview, publish, hide, delete; HTML & CSS; categories; leaving with unsaved text.
- Website: existing plain articles look the same; old links forward; banner and card on phone and computer.
- Import: 36 drafts, all photos there, a second run changes nothing.
- All existing tests of CMS, server and website still pass.
