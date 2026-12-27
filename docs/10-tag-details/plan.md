# Tag details: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The ERP details the shop added to its Excel are kept with each product, shown in System details and part of the product Excel, without touching prices, website or app.

**Architecture:** The new details join `TagDetails` / `TAG_COLUMNS` in the shared item-row file, so Edit Product, Add Multiple Products and the Excel upload carry them. Calculated values come from the sub-items and the pricing engine's breakup. One new CMS part shows them on both screens.

**Tech Stack:** CMS: React 19, Vite, node:test. Server: NestJS, Prisma, vitest.

**Spec:** `docs/10-tag-details/design.md`

## Global Constraints

- `saraappcms/src/utils/itemRow.ts` and `saraappbackend/src/products/item-row.ts` stay byte-identical.
- Metadata names: `Vch No`, `Vch Date`, `Center Name`, `Pcs`, `Tag Labour Rate`, `Oth Gold Wt`, `Di. Pcs`, `Di. Amt`, `Tag Di. Wt`, `Cost MRP`, `MRP`. `Di. Wt` and `Labour Rate` are read, never written.
- No database change, no website or mobile app change.

## Review Focus

- The Live Rate changes between download and upload: Di. Amt of a product with a diamond is no change. (Task 2)
- An older Excel with "Tag Date" and without the new columns uploads unchanged. (Task 2)
- A Di. Wt from the first import can be emptied and stays empty. (Tasks 1, 2)
- A draft saved in the browser before this change opens with empty new boxes. (Task 3)
- A row where only a new detail was typed is not skipped silently. (Task 3)

### Task 1: The item row and the server know the new details

**Files:** `itemRow.ts` + `item-row.ts`, `create-product.dto.ts`, `products.service.ts`; tests `item-row.test.ts`, `products-bulk.spec.ts`, `public-product.util.spec.ts`.

**Produces:** `TagDetails` + `vch_no, vch_date, center, pcs, labour_rate, oth_gold_wt, di_pcs, di_wt, di_amt, cost_mrp, mrp`; `TAG_NUMBERS: Partial<Record<keyof TagDetails, string>>` (key to label); `ERP_VALUE: Partial<Record<keyof TagDetails, string>>`; `BLANK_TAGS`; `tagProblems(tags): string[]`; `hasDiamond(item): boolean`; `subItemTotals(item): { di_wt, oth_item_wt, oth_item_amt }`.

- [ ] Failing tests for reading, first-import values, error texts, totals and problems; run; implement; run.

### Task 2: Excel download and upload

**Files:** `product-sheet.util.ts`, `edit-plan.util.ts`; tests beside them.

- [ ] Failing tests: header order equals the shop's sheet; calculated cells; typed and calculated Di. Wt / Di. Amt; older file; CLEAR; numbers; Undo data; run; implement; run.

### Task 3: The screens

**Files:** create `components/product-row/TagDetailsPart.tsx`; modify `bulkProducts.ts`, `productEdit.ts`, `ProductForm.tsx`, `ProductBulkForm.tsx`; tests `bulk-products.test.ts`, `product-edit.test.ts`.

- [ ] Failing tests for payload, blank rows, drafts and problems; run; implement; run; build and lint; look at both screens in the browser.

### Task 4: Whole check

- [ ] Server and CMS tests, both builds, the shop's own sheet through the upload reader, public product has none of the new details.
