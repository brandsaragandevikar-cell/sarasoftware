# Purity dropdown and Fixed price, step 1 (products): Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Purity is a dropdown per metal with a Fixed choice; a Fixed product costs the price typed (GST included), split into price without GST and GST with the GST % of the moment, on the CMS screens, the website/app and the Products Excel.

**Architecture:** A Fixed product is a metal line with purity `FIXED` whose `fixed_charge` holds the price including GST. The shared item-row module (CMS and server copies) builds, checks and reads such lines; the pricing engine prices them; the Excel reads Total + GST as the price for Fixed rows; customer-facing purity skips `FIXED`.

**Tech Stack:** CMS: React 19, Vite, Tailwind 4, node:test. Server: NestJS, Prisma 5, vitest. Mobile app: Expo (one mapping line).

**Spec:** `docs/09-fixed-price-products/design.md`

## Global Constraints

- `saraappcms/src/utils/itemRow.ts` and `saraappbackend/src/products/item-row.ts` stay byte-identical (CMS test `the CMS and server copies are identical`).
- Stored purity code `FIXED`, shown as `Fixed`. Metal line of a Fixed row: `{ component_type: 'METAL', material, purity: 'FIXED', weight: <net, 0 when no gross>, weight_unit: 'GM', rate_source: '<MATERIAL>_FIXED', fixed_charge: <price incl. GST> }`, no MAKING line.
- Split: `subtotal = toRupees(price × 100 / (100 + gst%))` (whole rupees, like every engine amount), `gst = price − subtotal`, total = price. No metal rate, labour, sub-item amounts, discount rules or invoice rounding.
- Exact texts: `Enter the price including GST`, `Price including GST must be a number`, `The fixed price is not set, so there is no price.`
- Purity choices: Gold `24K, 22K, 20K, 18K, 14K, 9K, Fixed`; Silver `Ornaments (92.5), Bar (999), Fixed`; Platinum `950, Fixed`. Other screens keep today's Purity box.
- Only existing CMS tokens and classes. No database change.
- The container-only `xlsx` path in `package.json` / `package-lock.json` is never copied back.

## Review Focus

- A Fixed row with no Gross Wt is saved from Add Multiple Products with weights 0 and the price line. (Task 4 test `a Fixed row without weight is priced and saved`.)
- Changing the metal of a Fixed row keeps Fixed. (Task 4 test `Fixed stays when the metal changes`.)
- A draft saved in the browser before this change opens with an empty fixed price. (Task 4 test `an old draft row gets an empty fixed price`.)
- A Fixed product without a price ("On request" in Total + GST) uploads unchanged. (Task 5 test `On request in Total + GST keeps the price`.)
- Opening and saving a Fixed product without touching the row writes no price details. (Task 1 test `a saved Fixed product reads back the same`.)

---

### Task 1: The item row knows Fixed

**Files:** Modify `saraappcms/src/utils/itemRow.ts`, copy to `saraappbackend/src/products/item-row.ts`. Test `saraappcms/tests/item-row.test.ts`.

**Interfaces — Produces:** `FIXED = 'FIXED'`; `ItemPart.fixed_price?: string` (price incl. GST as typed); `isFixed(item: Pick<ItemPart, 'purity'>): boolean`. `itemComponents`, `itemProblems`, `sameItem`, `itemFromSaved` handle Fixed (signatures unchanged).

- [ ] **Step 1: failing tests** in `item-row.test.ts` (`describe('Fixed price')`):
  - `a Fixed row is one metal line with the price, no labour`: `itemComponents({ material: 'SILVER', purity: 'FIXED', gross: '25', labour_type: 'PERCENT', labour_percent: '12', labour_fixed: '', labour_per_gram: '', fixed_price: '1030', subItems: [] })` deepEqual `[{ component_type: 'METAL', material: 'SILVER', purity: 'FIXED', weight: 25, weight_unit: 'GM', rate_source: 'SILVER_FIXED', fixed_charge: 1030 }]`.
  - `a Fixed row needs a price, not a weight`: no gross + price 1030 → `[]`; price `''` and `'0'` → `['Enter the price including GST']`; price `'abc'` → `['Price including GST must be a number']`; gross `'x'` → includes `'Gross Wt must be a number'`.
  - `a saved Fixed product reads back the same`: `itemFromSaved({ components: itemComponents(row), gross_weight: 25 })` → purity `FIXED`, fixed_price `'1030'`, unfit `null`, and `sameItem(row, item)`.
  - `sameItem compares the fixed price, not the labour`: labour changed → true; fixed_price `'1050'` → false.
- [ ] **Step 2:** `node --test tests/item-row.test.ts` → the four FAIL.
- [ ] **Step 3:** Implement in `itemRow.ts`; copy the file byte-for-byte to the server path.
- [ ] **Step 4:** `node --test tests/*.test.ts` → all PASS (identical-copy test included).

### Task 2: The engine prices Fixed products

**Files:** Modify `saraappbackend/src/pricing-engine/pricing-engine.service.ts` (`computeProductBreakupFromData`), `pricing-engine.types.ts` (`ProductPriceBreakup.fixed_price?: boolean`). Test: create `saraappbackend/src/pricing-engine/fixed-price.spec.ts` (setup as `product-labour.spec.ts`).

- [ ] **Step 1: failing tests:**
  - `a Fixed product costs the typed price, GST included`: SILVER FIXED `fixed_charge: 1030`, GST 3% → `price 1030`, breakup `{ subtotal: 1000, gst: 30, total: 1030, making: 0, stone: 0, other: 0, discount: 0 }`, `metal_rate: null`, `fixed_price: true`.
  - `when GST becomes 5% the customer price stays`: config `default_gst_rate: 5` → price 1030, subtotal 981, gst 49.
  - `labour, sub-item amounts and discount rules do not change it`: add MAKING 10%, OTHER `fixed_charge: 500`, a 10% DISCOUNT rule → price 1030.
  - `no price typed: no price`: `fixed_charge: 0` → price 0, `rate_missing: 'The fixed price is not set, so there is no price.'`.
- [ ] **Step 2:** `npx vitest run src/pricing-engine/fixed-price.spec.ts` → FAIL.
- [ ] **Step 3:** At the start of `computeProductBreakupFromData`, a METAL line with purity FIXED returns the Fixed breakup (GST from `gstFor` with scope `{ product_id, category_id, material, purity: 'FIXED', branch_id }`, `gold` = subtotal, `rounding_amount: 0`, `making_source: 'NONE'`).
- [ ] **Step 4:** whole backend suite → PASS.

### Task 3: Customers never see "FIXED" as a purity

**Files:** Modify `saraappbackend/src/search/product-facts.util.ts` (+ `product-facts.util.spec.ts`), `saramobileapp/src/services/productsApi.ts`.

- [ ] **Step 1: failing test** `a Fixed product shows the purity known elsewhere`: METAL purity FIXED, SILVER, metadata `Purity: '999'` → `facts.purity === '999'`; without metadata → same as a silver product without purity.
- [ ] **Step 2:** run it → FAIL. **Step 3:** skip `FIXED` where the metal line's purity is read; in the app, use `raw.facts?.purity` when the metal line says FIXED. **Step 4:** backend suite → PASS.

### Task 4: The item table: Purity dropdown and the Fixed row

**Files:** Modify `saraappcms/src/utils/liveRates.ts` (`purityChoices`), `components/PurityInput.tsx` (prop `forProduct`), `components/product-row/ItemTable.tsx` (Fixed cells, `RowPrice`), `components/product-row/SubItemsTable.tsx` (prop `fixed`), `pages/ProductForm.tsx` and `ProductBulkForm.tsx` (pass `fixed`), `utils/bulkProducts.ts`, `utils/productEdit.ts`. Tests: `tests/live-rates.test.ts`, `tests/bulk-products.test.ts`, `tests/product-edit.test.ts`, harness `check-fixed.mjs`.

**Interfaces — Produces:** `purityChoices(material: string): Array<{ value: string; label: string }>`; `PurityInput` prop `forProduct?: boolean`; `SubItemsTable` prop `fixed?: boolean`; `Preview.fixed_price?: boolean`.

- [ ] **Step 1: failing tests:** `purityChoices('GOLD')` values `['24K','22K','20K','18K','14K','9K','FIXED']`, SILVER `['92.5','999','FIXED']` (labels Ornaments, Bar, Fixed), PLATINUM `['950','FIXED']`; `Fixed stays when the metal changes`: `purityForMaterial('SILVER','FIXED') === 'FIXED'`; `a Fixed row without weight is priced and saved`: `previewBody` not null with the FIXED line, `rowPayload` gross 0 / net 0; `an old draft row gets an empty fixed price`: `restoreRow({ sku: 'A' }).fixed_price === ''`; `isBlank` false with only a fixed price; `editPreviewBody` for a Fixed row without weight is not null.
- [ ] **Step 2:** `node --test tests/*.test.ts` → FAIL.
- [ ] **Step 3:** Implement. Fixed row: Rate/g, Labour Rate Type, Labour, Labour Amt, Other Amt show `–`; Total + GST is a number box `aria-label="Price incl. GST, row n"`; sub-item Amount and Labour disabled with the note `Not added: the fixed price is the whole price.`; `RowPrice`: `Row n • Tag No | Fixed price, GST included | Total without GST | GST x% | Total with GST`.
- [ ] **Step 4:** node tests, `tsc -b`, oxlint (no new warnings) → PASS. Harness `check-fixed.mjs`: dropdown options per metal; typing 1030 in a Fixed row shows 1,000 and 30; sub-item Amount disabled → PASS.

### Task 5: The Products Excel reads and writes Fixed

**Files:** Modify `saraappbackend/src/imports/product-sheet.util.ts` (Purity help and allowed values with Fixed; `productCells` purity `Fixed`; Total + GST help), `edit-plan.util.ts` (`purityProblems` allows FIXED; `readItem` takes Total + GST as `fixed_price` for a Fixed row, ignoring `On request`; `itemChanges` adds the price). Tests: `edit-plan.util.spec.ts`, `product-sheet.util.spec.ts`.

- [ ] **Step 1: failing tests:** new line with Purity `Fixed` and Total + GST `1030` (no Gross Wt) → create with the Fixed line; an unchanged download of a Fixed product → `unchanged`; Total + GST `1050` → update with change `Total + GST 1030 → 1050`; `On request in Total + GST keeps the price`; Total + GST of a 22K product still ignored; purity cell `Fixed`, allowed values list `Fixed`.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** backend suite → PASS.

### Task 6: Look at it, then copy back

- [ ] **Step 1:** Screenshots of Add Multiple Products with a Fixed row (light and dark) and Edit Product of a Fixed product.
- [ ] **Step 2:** Copy the changed source files and this folder to the computer with change guards; there run CMS `tsc -b` and `node --test tests/*.test.ts`; show `git diff --stat`. Not committed unless asked.
