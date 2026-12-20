# Jewellery Pricing Engine: plan for your approval

Date: 18 December 2026. Status: **approved on 18 December 2026. Built and tested on 20 December 2026. Not yet deployed.**

Section 0 has the final state and the steps to go live. Sections 1 to 11 are the plan as you approved it.

---

## 0. Your decisions and progress

**Your answers (18 December):** Q1, Q2, Q5, Q6, Q7, Q8: OK, as suggested. Q3: no wastage, so wastage is left out (example 3 in section 6 becomes 89,507). Q4: VVS-EF, VS-GH, SI-IJ, plus Standard. Q9: you will ask your accountant; GST stays 3% until then.

**Changed from the plan while building**
- decimal.js comes with Prisma, which the project already uses, so no new package is needed.
- A planned rate starts when the server starts, and is checked every 10 seconds while it runs.
- GST and the default making charge in Settings can no longer be edited there. They are changed in Pricing Rules, with approval.
- A cashier also cannot change the weight or purity of a tagged piece on a bill.

- Website: the price filter and price sorting are hidden (`showPriceFilter` in `sarawebsite/src/config/site.ts`), because they would show prices while the site says "Price on Request".
- Rate addresses: `POST /api/admin/rates/versions`, `/versions/preview`, `/versions/:batchId/approve` and `/reject`. Several rates are sent and approved together.
- The 3% is measured from the rate 24 hours ago, so many small changes in one day also need approval. A first price (from 0) needs none.
- A person can never approve their own request. At least two Admin or Super Admin logins are needed.

### What was tested

| Check | Result |
|---|---|
| Backend tests | 351 pass. 42 are skipped because they need a test database or a Meilisearch server; 22 of them are the pricing tests below |
| Pricing tests on a real PostgreSQL database | 22 of 22 pass |
| Old engine compared with new, 20,000 random products and 20,000 bill lines | Products differ by Rs 2 at most. 10 bill lines differ, by Rs 2 at most |
| Website tests | 52 pass |
| CMS in a real browser: rates, approval, rules, setup report, product form, barcode, bills, bill check, settings | Pass |
| Mobile app | Type check passes. **Not tested on a phone** |
| Live database and the real ERP sheet | **Not tested**; tests used sample data that copies the live catalogue |

### Steps to go live

1. **Back up the live database.** `D:\GitRepo\SaraApp` has no backup script that is safe for this; do not run `copy-database-to-render.bat`.
2. Commit and push the code.
3. Render: deploy **sara-backend** first. It updates the database by itself when it starts.
4. Deploy **sara-cms**, then **sara-website**. Do all three soon after each other: the old billing screen does not match the new backend.
5. CMS > Live Rates: enter the diamond rates (Standard, VVS-EF, VS-GH, SI-IJ).
6. CMS > Pricing Rules: add the making charge rules. Coins need their own rule, or they get the default 12%. Another Admin approves.
7. CMS > Pricing Rules > Price Setup Report: download the Excel, check it, choose the products and save. This can be undone.
8. Check 10 products with a calculator.
9. Make a new build of the mobile app.

**To go back:** deploy the previous commit of all three services in Render. The database additions can stay; the old code ignores them.

### What staff will notice

- **Cashier:** rate and making charge are automatic. A typed discount up to the limit still works.
- **Manager and above:** may change the rate, making charge or weight on a bill, with a reason. These bills appear in Bill Check.
- **Pending bill:** keeps its price for 24 hours, then uses the current rates.
- **No rate, no bill:** if a needed rate is 0, the bill stops with a message. This includes diamonds.
- **Older mobile app versions:** favourites still show the old ERP amount until the new build is installed. A manager who changes a price in the old app gets a message asking for a reason, and the old app has no field for it.

---

## 1. Short summary

The project **already has a pricing engine** in the backend. It calculates metal value, diamond, making charge, stone, GST and rounding, and the CMS, mobile app, billing and quotations use it. I recommend improving this engine, not building a second one. Two engines could show two different prices for the same ring.

**The biggest problem is the product data, not the formula.** On the live site, 345 of 346 products have no price details saved (metal, purity, weight, making charge) in the form the engine reads. If you change the gold rate today, only about 1 product changes price. So the first job is to fill these details from your imported ERP sheet, after you check a report.

## 2. What works today and what is missing

| Your requirement | Today | Work needed |
|---|---|---|
| Metal value = weight x rate | Done | None |
| Making charge: percentage, fixed | Done, saved on each product | Add rules by category and metal |
| Making charge per gram | Missing | Add |
| Wastage % | Missing | Add |
| Diamond by carat | Done, but if a quality has no rate it uses any diamond rate | Add a rate for each quality, remove the guess |
| Stone charges | Done (fixed amount) | None |
| Product and category discounts | Missing (only discount typed on a bill) | Add |
| GST | Done, one rate per branch | Add a rule by category if your accountant needs it |
| Branch-specific pricing | GST, rounding and default making charge only | Extend to the new rules |
| Rate change updates prices | Done for products that have price details | Fill the missing details |
| Rate change updates search | Done on 18 December | None |
| Rate change for a future date and time | Missing | Add |
| Manager approval | Missing | Add |
| Rate change history | Done | Show approval details too |
| Product price history, last-week high and low | Missing | Add |
| Old bills keep their price | Done: amounts are saved on the bill | Also save the rules and rate used, and lock them |
| Exact decimal calculation | Missing: uses normal JavaScript numbers | Add decimal.js |
| Backend decides the price | Partly, see section 3 | Add limits |

## 3. Problems I found in the current code

I will fix these as part of this work.

1. **The mobile app can show an old price.** When a product has no calculated price, the app shows the sales amount from the imported ERP sheet. That amount does not change with the gold rate. The website shows "Price on Request" for the same product.
2. **A cashier can change more than the discount.** The 5% cashier limit checks only the discount. The billing API also accepts a typed making charge, stone charge and GST %, with no limit. A typed gold rate is also accepted unless that setting is turned off.
3. **An old fixed gold rate is in the code.** If no 22K or 24K rate is found, billing uses Rs 7,100 per gram. The gold schemes do the same when there is no 22K rate. It should stop and ask for the rate.
4. **Two active rates are possible.** Adding the same metal and purity twice keeps both active, and the newest one is used.
5. **Small rounding difference.** Product prices and bills round at different steps, so the same item can differ by a rupee or two.

## 4. Questions for you

Please answer these before I start. If you agree with my suggestion, write "OK".

| # | Question | My suggestion |
|---|---|---|
| **Q1** | Where should the **making charge** of the 345 products come from? (a) the labour values in the ERP sheet, (b) new rules by category, for example Rings 12%, or (c) the sheet first, and the category rule where the sheet is empty | **(c)** |
| **Q2** | Should the **website show prices** to customers, or keep "Price on Request"? | Keep "Price on Request" until you have checked the price report, then decide |
| **Q3** | Do you charge **wastage** separately? If yes, is the making % calculated on gold value only, or on gold + wastage? | Build it, keep it at 0%. Making % on gold value only, as it works today |
| **Q4** | **Diamonds:** one rate per carat, or different rates by quality (for example VVS-EF, VS-GH)? | Different rates by quality, plus one "Standard" rate. Please send me your quality list |
| **Q5** | **Approval:** which changes need a second person? | Rate change above 3%, and every change to making, wastage, discount or GST rules. A Price Manager or Manager requests, an Admin or Super Admin approves. Smaller rate changes start at once |
| **Q6** | **Billing:** may a cashier change the gold rate, making charge, stone charge or GST? | No. Manager and above only, with a reason. GST only from the rules |
| **Q7** | **Pending bills and quotations:** if the gold rate changes, keep the old price or use the new one? | Keep the old price for 24 hours (the quotation already says this), then use the new rate |
| **Q8** | **Discounts:** on making charge only, or on the full amount? Can two discounts apply together? | Allow both types. Only the best single discount applies |
| **Q9** | **GST:** please confirm the rates with your accountant, including whether making charge needs a different rate | Keep one rate, 3% on the full amount, as it works today |

**The question at the end of your document** ("recalculate all products, or only active ones?"): my answer is **only products that are active and available for sale**. A draft or inactive product gets the correct price when it is opened or activated, because the engine always calculates from the current rate. Sold pieces and finished bills never change.

---

## 5. Approaches compared

| | Approach | Good | Not good |
|---|---|---|---|
| **A (recommended)** | Improve the existing engine | One price everywhere; existing tests protect it; no new server cost | Must be changed carefully because billing uses it |
| B | New separate engine next to the old one | Clean start | Two engines, two possible prices, all screens must move |
| C | Everything in the document: JsonLogic, Dinero.js, BullMQ + Redis, 11 new tables | Very flexible | More cost and more to maintain than 346 products need |

### Libraries

| Library | Use it? | Reason |
|---|---|---|
| decimal.js | **Yes** | Exact calculation for weight, rate and percentage |
| Dinero.js | No | It does the same job as decimal.js here. Your document also says to avoid duplicate calculation |
| JsonLogic | No | Staff cannot safely write JSON rules. A simple rules screen covers all the cases in your list |
| BullMQ + Redis | Not now | Recalculating 346 products is a small job. The search update worker already in the project can do it. It can be added later if products grow to tens of thousands |
| Jest | No | The backend already uses Vitest, which does the same job |

## 6. Price formula

All steps use exact decimals. Each line is rounded to whole rupees once, at the same step for products and bills.

```
1. Metal value     = net weight x rate per gram
2. Wastage         = metal value x wastage %
3. Making charge   = metal value x making %   OR  net weight x Rs per gram   OR  fixed Rs
4. Diamond value   = carats x rate for that quality
5. Stone + other   = fixed amounts
6. Subtotal        = 1 + 2 + 3 + 4 + 5
7. Discount        = best single discount (on making charge or on subtotal)
8. Taxable amount  = 6 - 7
9. GST             = taxable amount x GST %
10. Final price    = 8 + 9, rounded by the branch setting
```

If a needed rate is missing or 0, there is **no price**: the product shows "Price on Request" and billing stops with a clear message.

### Examples (these become automatic tests; the rates are not real)

| Step | Example 1: your document | Example 2: rate raised to 12,200 | Example 3: all charges |
|---|---|---|---|
| Gold 5 g | 60,000 (at 12,000) | 61,000 | 60,000 |
| Wastage | 0 | 0 | 3,000 (5%) |
| Making 10% | 6,000 | 6,100 | 6,000 |
| Diamond | 0 | 0 | 20,000 (0.25 ct x 80,000) |
| Stone | 0 | 0 | 1,500 |
| Subtotal | 66,000 | 67,100 | 90,500 |
| Discount | 0 | 0 | 600 (10% of making) |
| GST 3% | 1,980 | 2,013 | 2,697 |
| **Final price** | **67,980** | **69,113** | **92,597** |

### Which rule is used

The most specific rule wins:

`value saved on the piece or product > product rule > category rule > metal + purity rule > branch default > company default`

For the same level, a branch rule wins over a company rule. Two active rules for exactly the same thing are not allowed.

## 7. Database changes

Your document lists 11 tables. The project already covers some of them, so only **3 new tables** are needed. Existing data is not deleted.

| Table in your document | What I will do |
|---|---|
| metal_rates | Already there (`MetalRate`). Add a rule: one active rate for each metal + purity |
| diamond_rates | Use `MetalRate` with the diamond quality in the purity field |
| pricing_versions | **New `RateVersion`**: rate, start date and time, status (pending, approved, rejected, applied), requested by, approved by, reason |
| making_charge_rules, wastage_rules, discount_rules, tax_rules, pricing_rules | **One new table `PricingRule`**: type, method, value, product / category / metal / purity / branch, start and end date, status, requested by, approved by |
| product_price_history | **New `ProductPriceHistory`**: product, price, breakup, rate used, time. A row is added only when the price changes |
| product_price_snapshots | New `pricing_snapshot` field on each bill item: weights, rate, rule used, every amount, engine version |
| pricing_audit_logs | Already there (`AuditLog`). Every rate, rule and approval action is written to it |

- Money in the new tables is stored as exact decimals.
- A database check stops any change to the `pricing_snapshot` of a finished bill.
- Bills made before this work stay exactly as they are.

## 8. What happens when the gold rate changes

1. The manager enters the new rate, with an optional start date and time, and sees a **preview**: how many products change, and old and new prices.
2. A small change starts at once. A big change waits for approval (Q5).
3. At the start time, the new rate becomes active and the old one stays in history.
4. Active products with that metal and purity get new prices, saved together: all or none.
5. Price history gets new rows, so last-week high and low are updated.
6. Search and the website refresh. This part already works.
7. Finished bills do not change.

**Future start time:** your server is on a free plan and can sleep, so a timer could be missed. The engine will therefore also check for a due rate each time it reads rates. The correct rate is used even if the server was asleep at the start time.

## 9. Screens and API

**CMS**
- **Live Rates:** start date and time, preview, "Waiting for approval" list, diamond qualities.
- **Pricing Rules (new):** making, wastage, discount and GST rules, with a test box that shows the price step by step.
- **Product form:** which rule was used, price history, last-week high and low.
- **Price Setup Report (new):** the 345 products, with Excel download.

**Mobile app:** stop showing the old ERP amount as the price. Show the calculated price or "Price on Request".

**Website:** no change until you decide Q2.

**API** (existing addresses stay the same)

| Address | Use | Who |
|---|---|---|
| `POST /api/admin/rates/:id/versions` | Request a new rate, now or later | Price Manager, Manager, Super Admin |
| `POST /api/admin/rates/versions/preview` | Show the effect, save nothing | Same |
| `POST /api/admin/rates/versions/:id/approve` and `/reject` | Approve or reject | Admin, Super Admin, not the same person who asked |
| `GET, POST, PUT /api/pricing/rules` | Manage rules; same approval steps | Same as rates |
| `GET /api/pricing/products/:id/history` | Price history, 7-day high and low | Staff who can see prices |
| `GET /api/pricing/setup-report`, `POST /api/pricing/setup-apply` | Check, then fill price details | Admin, Super Admin |

## 10. Work steps

Each step is tested and can go live by itself.

| Step | Work | Finished when |
|---|---|---|
| **1. Safe calculation** | decimal.js, one shared formula for products and bills, fix problems 3, 4 and 5 | All existing tests pass, and a comparison of every product and test bill shows no change except the listed rounding difference |
| **2. Rules** | `PricingRule`, wastage, per-gram making, diamond quality, discounts, Pricing Rules screen | Examples 1 to 3 pass and the right rule is chosen at every level |
| **3. Fill product details** | Price Setup Report, **you check it**, then apply | Every active product has a price, or a clear reason why not |
| **4. Rate versions and approval** | Future start time, preview, approval, recalculation | 12,000 to 12,200 gives 69,113 in CMS, app and search; the old bill is the same |
| **5. History** | Price history, last-week high and low | High and low are correct over 7 days |
| **6. Billing safety** | Limits from Q6, bill snapshot and lock, price hold from Q7, report comparing bills with calculated prices | A cashier cannot change a price by calling the API directly |
| **7. Mobile app and website** | Fix problem 1, show prices if you choose in Q2 | The same product shows the same price everywhere |

**Step 3 in detail.** The report shows, for each product: SKU, purity found, net weight, making charge and where it came from, diamond carats, calculated price, ERP sheet amount, and the difference. Products with missing purity or weight go in a separate list and are not guessed. Nothing is saved until you approve. Values already typed in the CMS are not overwritten, and the step can be undone.

## 11. Testing, going live and risks

**Tests**
- Formula: the examples above, every charge type, rounding modes, very small and very large weights, missing or zero rates.
- Rules: each level, start and end dates, overlapping rules.
- Approval: the wrong role, approving your own request, two people approving at the same time.
- Recalculation: an error in the middle changes nothing; 5,000 test products.
- Bills: a finished bill stays the same after rate and rule changes.
- All current backend, website and CMS tests must still pass.

**Going live**
1. Back up the live database.
2. Deploy backend, then CMS, then website. The mobile app needs a new app build.
3. Check 10 products by hand with a calculator before showing prices to customers.
4. If something is wrong, go back to the previous version. The database changes only add fields and tables, so the old version keeps working.

**Risks**

| Risk | What I will do |
|---|---|
| The ERP sheet has wrong purity or weight | You approve the report first; big differences from the ERP amount are marked |
| A wrong rate is typed | Preview, and approval for big changes |
| The live free database expires on **3 January 2027** | It must be upgraded or moved before then, or the live data can be lost |
| GST treatment is not correct | Your accountant confirms Q9 before step 2 goes live |

**Not included:** online payment or checkout, automatic gold rate from an outside service, Meilisearch setup (already built), and changes to the WhatsApp project. Tell me if you need any of these.

**Not checked:** I could not read the live database from here. The 345 of 346 count comes from my check for the 18 December report. How many products have a usable purity, weight and labour value will be known from the report in step 3.
