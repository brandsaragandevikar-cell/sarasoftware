# Old website addresses: design

Status: approved by the owner on 29 December 2026, with the suggestions in section 5.
Branch: `claude/adoring-chebyshev-8e2b82`, on top of `feat/blog-cms`.

## 1. What and why

The domain moves from the old website (saragandevikaronline.com) to the new one. Every old address that is not forwarded
then shows "page not found" and loses its place in Google. The blog is done. This work covers products, categories and
information pages. The blog forwards stay as they are.

## 2. What was found

Read from the public pages of both websites on 29 December 2026.

| | Old website | New website |
|---|---|---|
| Products | 2,390 | 344 |
| Addresses in the sitemap, without the blog | 14,470 (most products have several) | 407 |
| Products with a place in a collection | many | none: all 6 collection pages are empty |

- Both websites use the same item codes (`GBG-8829&GBG-8830`), so products are matched by code and not by name. The code comes
  from the name of the photo. 24 products were compared with the code on their page: all right.
- **235 old products have their page on the new website today. 2,155 do not**, and go to their category.
- **661 of these 2,155 go to a category page that is still empty** (Pendants, Kadas, Nathnis and others). Google may treat a
  forward to an empty page like a missing page.

## 3. How it works

1. **Product:** the website looks up the item code of the old address. If the product is on the new website, the visitor gets its
   page. If not, the category page. A product that is added later is found by itself; nobody has to change a list.
2. **Category and information page:** a fixed list, see 4.
3. All forms of an address work: `/bangle/22k-gold-bangles-5719-5720`, `/bangle?product_id=3803`,
   `/index.php?route=product/product&product_id=3803`, with capital or small letters, with page numbers and sorting.
4. These forwards are permanent (status 308). Browsers may remember them for one hour only, so a product that is added later
   gets its visitors.
5. If the server does not answer, or the address was never on the old website, the forward is temporary (307), so Google
   does not learn a wrong address.

One step only: an old address never leads to a second forward.

### Ways that were compared

| Way | For | Against |
|---|---|---|
| **A. Small address page on the website that looks up the code (recommended)** | finds later products by itself; no change in the server, database or CMS | one short question to the server for each old product address |
| B. Fixed list in `next.config.ts` | simplest | thousands of rules make every page slower; products added later still go to the category |
| C. Field "old address" for each product in the CMS, like the blog | staff can change it | needs a database change and work on every product |

## 4. The list

**Categories with a clear match** (gold, diamond, silver, platinum and Delica versions go to the same page)

| Old | New `/category/...` | Old | New `/category/...` |
|---|---|---|---|
| Bangles | `bangles` | Mini Set | `mini-set` |
| Chudi Bangles | `chudi-bangles` | Mini Set Earring | `mini-set-earring` |
| Copper Kadli | `copper-kadli` | Nathni | `nathni` |
| Kada | `kada` | Nazariya | `nazariya` |
| Kanser | `kanser` | Nose Pin | `nose-pin` |
| Bracelets | `bracelets` | Thushi | `thushi` |
| Lucky | `lucky` | Tika, Tikka | `maang-tikka` |
| Chains | `chain` | Pocha | `pocha` |
| Earrings | `earrings` | Shangar | `shangar` |
| Necklace | `necklace` | Bajubandh | `bajubandh` |
| Necklace Earring | `necklace-earring` | Bandi | `bandi` |
| Necklace Set | `necklace-set` | Juda | `juda` |
| Pendant | `pendant` | Payal, Anklet | `payal` |
| Pendant Set | `pendant-set` | Rings | `rings` |
| Mangalsutra, Mangalsutra Ser | `mangalsutra` | Watch | `watch` |
| Mangalsutra Pendant | `mangalsutra-pendant` | Murti, Frames | `murtis-frames` |
| Mangalsutra Earrings | `earrings` | Accessories | `accessories` |

**Whole metals:** Gold and Gold Collection to `/search?metal=gold`; Diamond, Silver, Platinum and their collections in the same way.
All Jewellery and `/shop-all` to `/search`.

**Pages**

| Old | New |
|---|---|
| `/about_us` | `/about` |
| `/customer-support` (contact) | `/contact` |
| `/privacy` | `/privacy-policy` |
| `/terms` | `/terms` (same address; the `index.php` form is forwarded) |
| `/delivery`, `/cancellation_policy` | `/exchange-policy` (contains both texts) |
| Frequently asked questions | `/faq` |
| `/suvarn-vruddhi-yojna` | `/schemes/suvarna-vruddhi` |
| Search, wishlist, old sitemap | `/search?q=...`, `/wishlist`, `/sitemap.xml` |
| Login, cart, checkout, compare | `/` (temporary; Google does not list them) |

## 5. The owner decides

| Nr | Old address | Products there | Suggestion |
|---|---|---|---|
| 1 | Antique, Fancy, Fusion, Office, Festive, Party and Wedding Wear, Valentine, Navratri, Ganesh Chaturthi, Rakshabandhan, Diwali, New Year | 0 to 486 each | All Jewellery (`/search`) for now, because the new collections are empty |
| 2 | Delica (main page) | 495 | All Jewellery, for the same reason |
| 3 | Rakhi | 44 | All Jewellery, or a new category "Rakhi" |
| 4 | Silver articles for the gods (Jasut, Moduk, Trishul) and gold articles | 73 and 16 | the silver and the gold list |
| 5 | Nath | 97 with Nathni | Nathnis, not Nose Pins |
| 6 | Silver Jodvi | 0 | the silver list |
| 7 | Apple, Canon, HP, HTC, Palm, Sony (samples of the shop software, not your brands) | 0 | no forward |

Without another answer the suggestions are used. Each one is one line and can be changed later.

## 6. Not part of this work

- Old photo addresses (Google Images). They end with the old website.
- `www.` and `http://` are set at the domain when it moves.
- Putting the missing products on the new website. It decides more than anything here how much of the place in Google stays.

## 7. For the builder

- `index.php` and the old short names lead to one route handler, as in `src/app/blogs/[[...path]]/route.ts`. The feed forward in
  `next.config.ts` runs first and stays.
- Plain functions without network in `src/lib/content/`, the list in `src/config/`; the lookup uses the public
  `GET /search/products?q=<code>` and accepts only an equal code (`GP18_16` = `GP18/16`).
- Categories are compared by their last number (`path=246_249` is 249).
- Tests: every address of the old sitemap gets a target; the target exists; no forward to a forward; the blog forwards are unchanged;
  no name of the list hides a page of the new website. No test uses the live server.
- Type check and build, then a try with the built website and a stand-in server on free ports (not 3000, 5173, 5174).
- Results: `docs/13-old-addresses/addresses.csv` (old and new address) and `result.md`.
