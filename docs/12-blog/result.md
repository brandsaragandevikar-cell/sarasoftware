# Blog in the CMS: result

Date: 29 December 2026. Branch: `feat/blog-cms`, on top of `feat/frontend-foundation`. Nothing is live, nothing is pushed, and
nothing was written to the live database. Prices, bills, GST, stock, products, users, the mobile app and the WhatsApp app are as
before.

## What there is now

**CMS, Website > Blog**

- **List:** photo, title, categories, state (Live, Planned, Draft, Hidden) and date; search and filters.
- **Article page:** title, web address without spaces (made from the title), short description, categories, tags with commas,
  author, card image, top banner, date, state.
- **Two editors:** a visual editor (headings, lists, links, photos, tables; text can be pasted from Word and Google Docs), or own
  HTML and CSS. Own CSS works only inside its article.
  A new article starts with HTML & CSS (asked by the owner on 30 December 2026); a saved article opens in the editor it was made in.
- **Categories** can be added, changed and deleted at any time. Deleting one keeps its articles.
- **Date:** a day in the future publishes the article by itself at midnight in India.
- **Preview** for computer and phone before saving.
- **Check for Google:** says in plain words what is good and what is missing.
- **Safety copy:** unsaved text is kept in the browser and offered again after a closed window or a power cut.
- **Login ended:** a small window asks for the password and the article is saved. This works everywhere under Website.

**Website**

- Banner on the article, "In this article" for long texts, category pages, further articles about the same subject.
- **RSS feed:** `/blog/feed.xml`, linked on the blog pages.
- **For Google:** article data (schema.org), sitemap with articles, categories, photos and true change dates, one main address for
  each page, title and description for each article, a permanent forward from every earlier address.

**Safety:** the server cleans every article when it is saved and again when it is shown. Scripts, forms, frames and photos of
other websites are taken out, and the CMS says what was removed.

## The 36 old articles

They are prepared and tested, but not in the live system. All come in as drafts.

- **Texts:** 26,589 words compared with the old pages. Only titles that stood twice are gone; in number 27 some words got a
  capital letter.
- **New titles:** 1 (shop name taken off), 2 (the old title was only the shop name), 3, 30 (full stop), 35 (spelling), 36.
- **Short descriptions, tags, search words and 40 photo texts** are new. Please read them before an article goes live.
- **Links** to old jewellery pages (3, 16, 19) lead to `/collections`.
- **No category on the old website:** 5, 7 to 35. Please choose one for each.
- **For a better place in Google:** 26 articles have no link to another page of the website; 27, 30, 31, 32, 33 and 34 have
  fewer than 300 words.

All 36 old addresses forward to the right article. 13 got a cleaner address:

| Nr | Old, after `/blogs/` | New, after `/blog/` |
|---|---|---|
| 1 | `?journal_blog_post_id=54` | `silver-jewellery-purity-tarnishing-care-guide` |
| 2 | `?journal_blog_post_id=53` | `ganesh-chaturthi-history-and-gold-jewellery` |
| 11 | `Gold_and_Silver_Prices` | `gold-and-silver-prices` |
| 26 | `Why-choose-BIS-hallmarked-jewellery-a-buyers-must-know` | `why-choose-bis-hallmarked-jewellery-a-buyers-must-know` |
| 27 | `reelmakingcompetition,reelcontest,videoreelcompetition` | `reel-making-competition-delica-by-sara-2025` |
| 28 | `Sara,Chef,Sandwich,Competition,2025` | `sara-master-chef-sandwich-making-competition-2025` |
| 29 | `Scholarship,Award,Talents,Student` | `sara-scholarship-award-2025-26` |
| 30 | `Scholarships-2023` | `scholarships-2023` |
| 31 | `Inauguration-Event` | `inauguration-of-sara-art-and-cultural-center` |
| 32 | `Sara-Scholarship-2024` | `sara-scholarship-2024` |
| 34 | `Sunil-Gandevikar` | `sunil-gandevikar` |
| 35 | `SARA-Flok-Art-Painting-Competiton` | `sara-folk-art-painting-competition` |
| 36 | `SARA_Gandevikar_Jewellers_Vadodara_Jewellery` | `sara-gandevikar-jewellers-story` |

### How to import them

Only with the owner's yes, after the new server is live. In `saraappbackend`:

1. `npm run build`
2. `node scripts/import-blogs/load.mjs "../Website Blogs Download"` shows the database and the photo storage, and stops.
3. The same with `--yes` stores the articles. Running it again adds nothing twice.

The settings of this computer do not lead to the live database. For the live system use `node --use-system-ca scripts/import-blogs/load-online.mjs
"../Website Blogs Download"` instead: it asks for a CMS login (Admin or Product Manager) and stores the drafts through the CMS.

`Website Blogs Download/prepared` holds the prepared texts and photos. `prepare.mjs` makes it again if needed. The folder is
257 MB and does not belong in Git.

## Going live

1. Merge `feat/frontend-foundation`, then `feat/blog-cms`.
2. Server first (the database change only adds things and runs at the start), then the website and the CMS.
3. Import the old articles.
4. Make them Active when the domain moves to the new website. Before that, Google would see every article twice.
5. Keep the old website online until the import is done.

## Checks

| Part | Result |
|---|---|
| CMS | 193 unit tests and 71 browser tests pass; lint without errors, build fine |
| Server | 576 tests pass, and 39 more on a real test database; types and lint fine |
| Website | 68 tests pass; types and build fine |
| Import | 36 articles stored as drafts, opened and saved in the CMS: no field changed; a second run adds nothing |
| Website with the 36 articles | all old addresses, sitemap and feed right; every article fits a phone |

The three database test files (`website-blog-db`, `pricing-db`, `imports-db`) need one test database each, or must run one after
the other. On one database at the same time they disturb each other.

The review of the whole branch was done by the author, not by a second person. It found and fixed: further articles were not
about the same subject, long addresses made a page wider than a phone, and two gaps in the cleaning of own CSS.

## Known limits

- **Page error 418**, older than this work: corrected on 29 December 2026 (`sarawebsite/patches/react-hydration-fix.cjs`).
- A missing page answers with status 200 and "noindex" instead of 404, like products and stores today.
- The Back button of the browser cannot ask about unsaved text; the safety copy is there for that.
- Outside Website, the CMS does not yet ask for the password when the login ends.
- Two people who save the same article at the same time: the last one wins, as in the rest of the CMS.
