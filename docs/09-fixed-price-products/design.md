# Purity dropdown and Fixed price: step 1, products

Date: 24 December 2026. Status: step 1 built 24 December 2026; step 2 (bills, quotations, tags) built 25 December 2026, see section 7.

## 1. What you asked for

1. In the item table of **Add Multiple Products** and **Edit Product**, Purity is a dropdown that depends on the Metal:
   - Gold: 24K, 22K, 20K, 18K, 14K, 9K, Fixed
   - Silver: Ornaments, Bar, Fixed
   - Platinum: 950, Fixed (Platinum was not in the request; 950 is the only platinum rate)
2. **Fixed**: the item is sold at one price that already includes GST. You type that price; the screen shows the price
   without GST and the GST, worked out with the GST % of today. Example at 3%: ₹1,030 = ₹1,000 + ₹30 GST.
3. When GST changes, the customer price stays what you typed (your answer **A**). At 5% the same ₹1,030 becomes
   ₹981 + ₹49 GST.
4. The same fixed price on the website and app, in the CMS screens and in the Products Excel.
5. Step 2, later: Jewellery Bills, quotations and price tags charge the same fixed price.

Why: some items are sold at a set price, not by weight × Live Rate.

## 2. Decisions

| Question | Decision |
|---|---|
| Purity choices | Gold 24K, 22K, 20K, 18K, 14K, 9K, Fixed. Silver Ornaments, Bar, Fixed (saved as 92.5 and 999, as today). Platinum 950, Fixed. |
| A saved purity that is not in the list (for example 916) | Stays shown in the dropdown until someone picks another one. |
| Where the fixed price is typed | The **Total + GST** cell of that row becomes a box. |
| What the typed price includes | GST. Total (no GST) = price ÷ (1 + GST %), rounded to the rupee like every other amount of the engine. GST = price − Total (no GST). |
| Which GST % | The same as for other products: the GST rule in Pricing Rules (product, category or metal), else Settings. |
| GST changes later | The customer price stays; only the split changes. |
| Rate / g, Labour Rate Type, Labour, Labour Amt, Other Amt | Not used for a Fixed row: shown as –. |
| Gross Wt | Optional for Fixed; when typed it is saved, for stock and for the weight shown on the website. |
| Sub-items | Can still carry weights (Less from net). Their Amount and Labour are not added: the boxes are greyed with a note. |
| Discounts from Pricing Rules | Do not change a Fixed price. |
| Rounding | None: the price is exactly what you typed. |
| Purity shown to customers | "Fixed" is not a purity: the website and app show the purity of the tagged piece or of the ERP sheet when it is known, otherwise the same as for a product without a purity today. |
| Products Excel | Purity can be Fixed. For a Fixed row, Total + GST is the price including GST and can be changed; for other rows it stays read only. The check page shows old → new. |
| Bills, quotations, price tags | Step 2: see section 7. |
| "Also apply ... to all pending pieces" (Edit Product) | Unchanged in step 1: those products keep the purity of their own piece. |

## 3. The screens

A Fixed row in the item table:

```
Metal   Purity    Gross Wt  Less Wt  Net Wt  Rate/g  Labour Rate Type  Labour  Labour Amt  Other Amt  Total (no GST)  GST 3%  Total + GST
Silver  Fixed ▾   25.000    0.000    25.000  –       –                 –       –           –          1,000           30      [ 1030 ]
```

The price line under the table:

```
Row 2 • SVR-101    Fixed price, GST included    Total without GST ₹1,000    GST 3% ₹30    Total with GST ₹1,030
```

A row with Fixed and no price (or 0) cannot be saved: "Enter the price including GST".

## 4. The price engine

- A product is Fixed when its metal line has purity FIXED. The price including GST is kept on that line
  (no database change).
- Price = the typed price. Total (no GST) and GST as in section 2. No metal rate, labour, sub-item amounts,
  discount rules or rounding.
- This is the price everywhere the product price comes from the engine: website, app, the CMS item table, the
  Products page, Price History, and the Live Rates "prices that change" preview (a Fixed price does not move with
  the rates).
- A Fixed product without a price shows no price: "The fixed price is not set, so there is no price."

## 5. How it is built

Approaches considered:

1. **Keep the price on the product's metal line, with purity Fixed** (chosen). No database change; Edit Product,
   Add Multiple Products, the Excel and the engine already save and read these lines together.
2. A new "fixed price" field on the product: a database change, and new saving code everywhere products are written.
3. Save the price without GST and add GST on top: that is option B, which you did not choose.

Parts:

- The shared item-row file (CMS and server copies, kept identical) learns Fixed: the price including GST (kept in the
  metal line's fixed amount, which metal lines do not use today), the checks, how it is saved and read back.
- The engine prices Fixed lines as in section 4.
- The Products Excel reads and writes Fixed.
- The customer-facing purity skips Fixed (server facts and the mobile app; the app needs its next update to show it).
- Checks: unit tests for the item row, the engine and the Excel; both screens in Chrome with made-up data.

## 6. Left to the builder

Wording of notes and hints, the exact look of the Fixed row, test data.

## 7. Step 2: bills, quotations and price tags

| Question | Decision |
|---|---|
| Price on a bill | The typed price, GST included, for each piece. Weight, Live Rate, making and stone charges do not count, not even when a manager types them. |
| Discount | Allowed, within the same limits. It comes off the price including GST: ₹1,030 less ₹30 = ₹1,000. The bill saves its part without GST, so the amounts add up. Pricing Rule discounts do not apply. |
| Pending bill | Keeps its price for 24 hours, like other items. |
| No price set | The bill or quotation is refused: "The fixed price is not set, so there is no price." |
| Bill PDF | "Fixed" in the Rate column, "-" for Making. |
| Barcode screen | Shows the fixed price. Tagging a piece or correcting its weight keeps the price of a Fixed product. |
| Quotation (mobile app) | A Product Code box. With a code, the price comes from the product; without one, a custom order as before. |

Built in `fixed-price.util.ts` (the split) and `computeLineItemsPricing` (the line), so all of these use one calculation.
No database change.
