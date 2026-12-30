# Old website addresses: result

Date: 30 December 2026. Branch: `claude/adoring-chebyshev-8e2b82`, on top of `feat/blog-cms`. Nothing is pushed or live.
The server, the database, the CMS and the apps are unchanged.

## What there is now

Every product, category and information page of the old website (saragandevikaronline.com) leads in one step to the right page here.

- **Product:** the website looks up the item code. If the product is here, the visitor gets its page, otherwise its category. A
  product that is added later is found by itself.
- **Category and page:** fixed list, as approved in `design.md`, section 4 and 5.
- **All forms** work: `/bangle`, `/bangle/22k-gold-bangles-5719-5720`, `/bangle?product_id=3803`, `/index.php?route=...`, with capital
  or small letters, page numbers and sorting.
- **Permanent (308)** when the target is sure. **Temporary (307)** when the server does not answer or the address never existed.

| Where | What |
|---|---|
| `products.csv` | all 2,390 old products: number, item code, old address, page on 29 December 2026, category |
| `design.md`, section 4 and 5 | old and new address of categories and pages |
| `sarawebsite/src/config/old-website.ts` | the list of categories and pages; to change a target, move its number or name |
| `sarawebsite/src/config/old-products.ts` | the list of products |

## Checks

Built website with a stand-in server that holds the public product list of 29 December. The live server was not used for tests.

| Check | Result |
|---|---|
| Every address of the old sitemap, without the blog, and two pages of the menu | 14,472 called, none wrong, one step each |
| The pages they lead to | 249 different ones, all open |
| The 72 blog addresses of the old sitemap, before and after | the same answers |
| All 407 pages of the new website, before and after | the same answers |
| Server switched off, and server that never answers | 120 products each: temporary forward to the category |
| Tests, types, build | 85 tests pass, types and build fine |
| Together with `feat/blog-cms` of 30 December (`5ccd422`) | no conflict, 92 tests pass, build fine |
| Item codes compared with the old product pages | 60 of 60 in the last sample; 43 unusual ones corrected from their page |

## For the owner

1. **Products first, then the domain.** 235 old products have a page here, 2,155 do not. 661 of them lead to a category that is
   still empty: Pendants 158, Kadas 133, Nathnis 97, Mangalsutra Pendants 67, Shangar 49, Chudi Bangles 26, Copper Kadli 23,
   Nazariyas 19, Nose Pins 16, Kanser 14, Pocha 13, Thushi 10, and six more with fewer.
2. **Collections.** Antique, Festive, Wedding and the others lead to All Jewellery, because no product here belongs to a collection. When the
   collections are filled, their numbers can move in `old-website.ts`.
3. **"Monthly Investment"** (old product 441) was not jewellery. It leads to the Suvarna Samruddhi scheme. This was not in the design.
4. **When the domain moves:** `www.` and `http://` must lead to the new address too, and the new sitemap goes to Google Search Console.

## Corrected on the way: category pages after a build

If the server slept or was down while the website was built, category and collection pages answered with error 500, also when the server
was back. 12,545 old addresses lead to category pages, so the owner asked to correct it on 30 December.

- **Cause:** both pages gave Next.js a list of addresses to prepare during the build, and also read the filters of the address. When the
  list was empty, Next.js took the pages for fixed ones, and every visit failed.
- **Correction:** the list is gone from `category/[slug]/page.tsx` and `collections/[slug]/page.tsx`. Both pages were already made new for
  every visit, so nothing changes for visitors.
- **Test:** `tests/page-modes.test.ts` fails when a page has both again.
- **Checked:** built with the server off and opened with the server on, all category, collection and other pages open, also a made-up showroom. In a normal build all 407
  pages, the blog addresses and the 14,472 old addresses answer as before.

## Found on the way, not changed

- **The sitemap of the new website stops at 1,200 products** (20 pages of 60 in `sitemap.ts`). Today there are 344.
  Corrected on 30 December 2026, see `docs/13-menu-charts-shadcn/result.md`.
- **The live website is slow after a pause:** one category page needed 25 to 42 seconds on 30 December, and one call failed with 502.

## Known limits

- Old photo addresses (Google Images) are not forwarded.
- `/apple`, `/canon`, `/hewlett-packard`, `/htc`, `/palm` and `/sony`, samples of the old shop software, have no page any more.
