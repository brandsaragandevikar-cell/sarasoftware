# Old website addresses: implementation plan

> For whoever carries this out: work task by task, tests first (`superpowers:executing-plans`).

**Goal:** Old product, category and information page addresses lead in one step to the right page of the new website.

**Architecture:** Plain data in `src/config`, one plain function that reads an old address, one route handler at `/old-website` that
looks up the item code and answers. The old short names reach the same handler through a rewrite in `next.config.ts`.

**Tech stack:** Next 15 (app router), `node --test`. No new library.

**Spec:** `docs/13-old-addresses/design.md`

## Global constraints

- The blog forwards (`/blogs/...`, the RSS feed) and the pages of the new website do not change.
- Status 308 for a known address, 307 when the server does not answer or the address was never on the old website.
- No change in the server, database, CMS, mobile app or WhatsApp app.
- Tests never use the live server, `saraappbackend/.env` or port 3000, 5173, 5174. Trial: website 4175, stand-in server 3101.
- Nothing is pushed or put live.

## Review focus

1. A code that is the beginning of another code (`BD-6`, `BD-60`): only the equal code counts.
2. The server is asleep: temporary forward to the category, never a permanent one.
3. An old name that is also a page of the new website now or later (`/terms`): the page wins.
4. Broken addresses (`/bangle/%E0%A4%A`, `product_id=abc`): a forward, not an error page.
5. Old addresses with sorting and page numbers: these do not travel to the new address.

## Task 1: Data and the function that reads an old address

Files: new `sarawebsite/src/config/old-products.ts`, `src/config/old-website.ts`, `src/lib/content/old-shop.ts`,
`tests/old-shop.test.ts`.

- `OLD_PRODUCTS: Record<string, string>`: category page to `"number:code number:code"`. `OLD_PRODUCT_NAMES`: short name to number.
- `old-website.ts`: `OLD_CATEGORIES` (page to numbers), `OLD_CATEGORY_NAMES`, `OLD_PAGES`, `OLD_INFORMATION`, `OLD_ROUTES`. No imports, because
  `next.config.ts` reads it too. `oldNameRewrites(): { source: string; destination: string }[]`.
- `oldShopAddress(pathname: string, query: URLSearchParams): { to: string; code?: string; known: boolean } | null`; `null` is
  "no page any more" (the sample brands).
- `sameCode(a: string, b: string): boolean`: capital letters and `-`, `_`, `/`, space make no difference; `&` and `.` do.
- Tests: the examples of the design; every category number and name of the old sitemap; every target is a page of the new website and
  not itself forwarded; no name equals a folder in `src/app`; review focus 3, 4, 5.

## Task 2: Lookup and handler

Files: `src/lib/api/catalog.ts` (`findProductByCode(code: string): Promise<{ slug?: string; answered: boolean }>`, over
`GET /search/products?q=`), new `src/app/old-website/route.ts`, `next.config.ts` (`rewrites`).

- `OLD_ROUTES` leaves out `journal3/blog/...`; the handler gives these to the blog handler, which stays as it is.
- 308 with `Cache-Control: public, max-age=3600`.

## Task 3: Proof and papers

- All tests, type check, build.
- Built website on 4175 with a stand-in server on 3101 that knows the 344 products: every address of the old sitemap is called;
  each needs the right target, one step, and a target that exists. Once more with the stand-in server switched off (sample).
- The addresses of the blog are called before and after the change and compared.
- `docs/13-old-addresses/products.csv`, `result.md`. Commit.

## State on 29 December 2026

Tasks 1 and 2 are done. Of task 3, the tests, the type check and a trial of 14 addresses on a development server are done.
Open: the build, the call of every address of the old sitemap, the comparison of all blog addresses, `result.md`.
Port 4175 was in use by another program, so the trial used 4187 and 3187.
