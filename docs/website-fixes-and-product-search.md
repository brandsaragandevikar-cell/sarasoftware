# Website fixes and product search: completion report

18 December 2026. Covers "Website Fixes, Product Catalogue, Faceted Search & Non-Regression Test Plan" v1.0.

## Status

| Phase | State |
|---|---|
| 0 Audit and baseline | Done. Before any change: backend 244, website 40, CMS 28 tests, all passing; all builds passing. No existing failures. |
| 1 Website fixes | Done |
| 2 Product data and filters per category | Done |
| 3 Search API and indexing | Done. **Not yet run against a real Meilisearch server** (see "Still to do") |
| 4 Search and filter screens | Done |
| 5 Excel import | Done. Tested on a local database only |
| 6 Staging, UAT, production | Not started: nothing is committed, deployed or changed in any live database |

## What was wrong

- **New Arrivals 404s.** 13 products have `&` or `/` in their web address (`bangles-GBG-8829&GBG-8830`, `dimond-ring-GDR/719`).
  Links did not encode them and the page did not decode them. Fixed in the links and the page; no address was changed.
- **Missing category and collection images.** None of the 36 categories or 6 collections has an image in the CMS. The website now
  uses the CMS image, then a photo of one of its products, then the SARA logo.
- **Full-screen button moving.** It was attached to a box that grew with the text beside it. It now belongs to the photo.
- **Public API exposed internal data.** `/api/products` returned the whole ERP row of each product, including labour rate and
  amount. Only the columns the mobile app uses are returned now.

## Decisions to confirm (requirements, section 22)

| # | Question | What is built |
|---|---|---|
| 1 | Diamond filter | Every product with diamonds, including diamond-studded gold (it is under Gold too) |
| 2 | Price | The live price from Live Rates and the product's pricing components. 345 of 346 live products have no components, so they stay "Price on request" and are outside the price filter. The price filter appears only where products have a price |
| 3 | Ratings | No source of product ratings exists, so there is no rating filter or sorting |
| 4 | Availability | "Available in store" (stock in an open branch) or "On request" |
| 5 | Public specifications | Metal, purity, gross and net weight, diamond and stone weight, category attributes, hallmark yes/no, brand, product code. The HUID number itself is not shown |
| 6 | Existing products in an import | The person importing must choose: skip, update or report as errors |
| 7 | Cookies | Necessary, Performance, Targeting, Functional. The wording is new and needs your approval |
| 8 | Frequently Bought Together | Only real bills: shown when two products were on at least two bills together, otherwise the section is left out |

## Behaviour worth knowing

- Empty categories are hidden in the menu, on the home page and on the not-found page. 22 of the 36 live categories are empty at present.
- Google Maps on the showroom pages waits for functional cookies or a click on "Show map".
- Metal and purity come from, in order: pricing components, stock pieces, the imported ERP columns. Rules and examples:
  `saraappbackend/src/search/product-facts.util.ts` and its test.
- Coins are products with type "Coin or bar" or in the category Coins & Bullion. The name is never used.

## Search

`GET /api/search/products`: `q, category, subcategory, collection, metal, purity, brand, availability, branch, minPrice, maxPrice,
minWeight, maxWeight (net weight in grams), attributes (key:value, repeatable), sort, page, pageSize (max 60)`. Unknown parameters or values get a 400.
`GET /api/search/suggest?q=`: suggestions. Limit: 120 requests a minute per visitor; the website server is exempt through `WEBSITE_API_KEY`.

**Engine.** With `MEILISEARCH_HOST` set the backend uses Meilisearch, otherwise (or while it is down) it searches the database with the
same filters and counts. At 5,000 test products database search took 7 to 50 ms.

**Staying up to date.** Database triggers record every product change in `SearchOutbox`. A worker in the backend sends them to the index
within about 5 seconds and refreshes the website. If Meilisearch is down, changes wait.

**Admin** (Super Admin, Admin, Product Manager): `GET /api/admin/search/status`, `POST /api/admin/search/reindex`
(safe to repeat, no downtime), `POST /api/admin/search/retry-failed`.

**Index settings:** `INDEX_SETTINGS` in `saraappbackend/src/search/meilisearch.engine.ts`. Spelling variants: `SYNONYM_GROUPS` in `search.types.ts`.

## Excel import

CMS > Products > Excel Download / Upload: choose Edit existing products or Add new products, then Check File. Checking changes nothing. See docs/05-product-excel/product-excel-plan.md.
All products of an import are saved together or not at all; photos follow. An update writes only filled-in cells.
Unknown categories are now errors (they used to be created silently). Each import keeps its created product ids and the previous values
of updated products in `ProductImport.summary`, for recovery.

## Database changes

`prisma/migrations/20261218120000_product_search`: new columns (`Product.product_type, brand, keywords, attributes`,
`Category.attribute_schema`, `ProductImport.skipped_count, summary`), the table `SearchOutbox` and the triggers `sara_search_*`.
Nothing existing is changed or removed, except that the category Rings gets the filter "Ring size". Safe to run twice.

## Tests

| Where | Command | Result |
|---|---|---|
| Backend | `npm test` | 343 passed, 20 skipped (they need a real Meilisearch server) |
| Website | `npm test` | 51 passed |
| CMS | `node --test tests/*.test.ts` | 29 passed |
| Browser (Chromium at 1440, 820 and 390 px) | Scripted checks, not part of the repository | 72 of 72 passed: cookies, links, menu, product page, gallery, search, filters, layouts |
| CMS to website | Scripted checks | 11 of 11 passed: import, new category filter, publish and unpublish |

Not tested: Safari, Firefox, Edge, real phones, a screen reader, live payments, and login and Gold SIP flows beyond their existing unit tests.

## Still to do

1. **Test with a real Meilisearch server** (Docker needed):
   ```
   cd saraappbackend
   docker compose up -d meilisearch
   MEILI_TEST_HOST=http://localhost:7700 MEILI_TEST_KEY=sara_dev_master_key npx vitest run src/search
   ```
   In PowerShell: `$env:MEILI_TEST_HOST="http://localhost:7700"; $env:MEILI_TEST_KEY="sara_dev_master_key"; npx vitest run src/search`
2. Choose hosting for Meilisearch (Meilisearch Cloud, or a Render service with a disk). Give the backend a key limited to the product
   index, not the master key. The site works without it until then.
3. Upload images for the 5 collections without products: daily-luxury, modern-elegance, royal-heritage, solitaire-dreams, heritage-temple.
4. Staging, business approval, then production.

## Deploying

1. Back up the database. Note that `saraappbackend/.env` points to a hosted Supabase database: use a local or staging database to try this out.
2. Run `npm install` in `saraappbackend`.
3. Deploy the backend first (`prisma migrate deploy` runs on start), then the website and the CMS.
4. Optional: set `MEILISEARCH_HOST` and `MEILISEARCH_API_KEY` on sara-backend. The index builds itself; check `/api/admin/search/status`.
5. Check: home page, menu, a New Arrivals product, search with two filters, cookie settings, Gold SIP login, a test import with Check File.

**Rollback.** Redeploy the previous commit of all three services. The new columns and table can stay. To stop the triggers as well:
```sql
DROP FUNCTION IF EXISTS sara_search_queue_product() CASCADE;
DROP FUNCTION IF EXISTS sara_search_queue_all() CASCADE;
```
To switch off only Meilisearch, remove `MEILISEARCH_HOST`.
