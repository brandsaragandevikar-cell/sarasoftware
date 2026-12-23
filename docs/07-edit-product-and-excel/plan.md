# Edit Product in the item-table layout and a complete product Excel: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Edit Product opens in the Add Multiple Products layout; the products table's Download -> Excel gives every detail of that screen (Products + Sub-items sheets) and the Excel upload updates all of it.

**Architecture:** One dependency-free item-row module (weights, labour, sub-items, price details, checks, saved product -> row) is kept in identical copies in the CMS and the server. The CMS Edit screen and Add Multiple Products share the item table, row price and sub-items table. The server writes and reads the new Excel with one column list, and its edit plan uses the same item-row module, so screen and Excel agree.

**Tech Stack:** CMS: React 19, Vite, Tailwind 4, node:test. Server: NestJS 12, Prisma 5, SheetJS (xlsx), vitest.

**Spec:** `docs/07-edit-product-and-excel/design.md`

## Global Constraints

- Opening and saving a product never changes its price: price details and weights are written only when the item row or a sub-item changed (or the person chose "Change them here" / "Use these details for the price").
- Use the CMS's existing classes and tokens only (`text-heading`, `text-ink-400`, `bg-surface`, `border-fg/5`, `rounded-2xl` cards, `cell`/`tallCell` boxes). No new colours or fonts.
- Labour Rate Type labels: `% of Amount`, `Fixed`, `Per gram`. Typed labour `0` means no labour (it overrides the Pricing Rules).
- Unexplained less weight is a sub-item: type Other, name `LESS WT`, Less from net ticked, no amount.
- Excel sheet names: `Products`, `Sub-items`, `How to fill`, `Allowed values`. Empty cell keeps a value, `CLEAR` empties it, `DELETE` in Action deletes.
- The "Add new products" sample Excel and its upload stay as they are.
- `saraappcms/src/utils/itemRow.ts` and `saraappbackend/src/products/item-row.ts` stay byte-identical.

## Review Focus

- A product imported from the ERP (gross and net weight, no sub-items, labour as a MAKING line) opens with a LESS WT line, its labour in the right type, and saving without touching the row sends no price details. (Task 1 `itemFromSaved` tests, Task 4 `editPayload` test.)
- A downloaded Excel uploaded unchanged shows "No change" for every product, including products with sub-items, LESS WT lines, photos and recommended products. (Task 6 test `an unchanged download has no changes`.)
- Old "all products" Excel (Making Charge % columns) uploaded to Edit existing products is refused, not half-applied. (Task 6 test `refuses the old layout`.)
- A tagged product: Excel may change its labour and names but not metal, purity, gross weight or sub-item weights. (Task 6 test.)
- Sub-items sheet lines for a product that is not on the Products sheet are reported, not silently applied. (Task 6 test.)

---

### Task 1: Item-row module (CMS copy, server copy, identical-copy test)

**Files:**
- Create: `saraappcms/src/utils/itemRow.ts`
- Create: `saraappbackend/src/products/item-row.ts` (copy)
- Test: `saraappcms/tests/item-row.test.ts`

**Interfaces:**
- Produces:
  - `type LabourType = 'PERCENT' | 'FIXED' | 'PER_GRAM'`, `type SubItemType = 'STONE' | 'DIAMOND' | 'OTHER'`
  - `interface SubItem { key; type; name; quality; less: boolean; weight; amount; labour }` (strings except less/type)
  - `interface ItemPart { material; purity; gross; labour_type; labour_percent; labour_fixed; labour_per_gram; subItems: SubItem[] }`
  - `interface TagDetails { huid; item; sub_item; size; design_code; counter; tag_date }`, `TAG_COLUMNS` (HUID, Item, Sub Item Name, Size, Design Code, Cntr Name, Tag Gen. Date), `tagDetailsOf(metadata: unknown): TagDetails` (tag date: Excel serial or DD-MM-YYYY/DD/MM/YYYY -> YYYY-MM-DD, else as saved)
  - `interface SavedComponent`, `interface SavedProduct { gross_weight?; net_weight?; metadata?; components? }`
  - `LESS_WT = 'LESS WT'`, `CARAT_IN_GRAMS = 0.2`, `newKey()`, `blankSubItem()`
  - `lessWeight(item)`, `netWeight(item)` (grams, 3 decimals)
  - `itemComponents(item: ItemPart): SavedComponent[]` — METAL (+ MAKING per gram for PER_GRAM, + MAKING zeros when the typed labour is exactly 0) + one component per sub-item with `metadata: { label, less, n }`
  - `itemProblems(item: ItemPart): string[]`
  - `sameItem(a: ItemPart, b: ItemPart): boolean`
  - `itemFromSaved(product: SavedProduct, fallback?: { material?: string | null; purity?: string | null }): { item: ItemPart; unfit: string | null }`

- [ ] **Step 1: Write the failing tests** in `tests/item-row.test.ts`:
  - `net weight is gross minus the sub-items with Less from net, diamonds in carat x 0.2`
  - `itemComponents: % of Amount labour on the metal line; Fixed as labour_amount; Per gram as a MAKING line with per_gram_charge; typed 0 adds a MAKING line of zeros; empty labour adds nothing`
  - `itemComponents: sub-items keep label, less and their position n`
  - `itemProblems: purity, gross, net <= 0, Fixed or Per gram without an amount, diamond without carat, stone without a name, a number that is not a number`
  - `sameItem ignores keys and number spelling (5.5 = 5.50) but not '' versus '0' labour`
  - `itemFromSaved` cases: Add Multiple Products product round trip (`sameItem` with the row it was made from); MAKING percent -> PERCENT; MAKING fixed -> FIXED; MAKING per gram -> PER_GRAM; MAKING all zero -> PERCENT '0'; unnamed STONE/OTHER -> names STONE/OTHER with amount; ERP product gross 5.5 net 4.8 -> LESS WT 0.7; barcode STONE 0.3 g without a saved less flag and gross-net 0.3 -> less true and no LESS WT; sub-items ordered by `metadata.n`; no components -> fallback metal and purity, unfit null; unfit for two metal lines, labour in two parts, % labour on a stone, net above gross minus sub-items, components without a metal line
  - `the CMS and server copies are identical` (reads `../saraappbackend/src/products/item-row.ts`; skips when the folder is not there)
- [ ] **Step 2: Run** `node --test tests/item-row.test.ts` in `saraappcms` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `saraappcms/src/utils/itemRow.ts` (no imports; erasable TypeScript only). Copy it to `saraappbackend/src/products/item-row.ts`.
- [ ] **Step 4: Run** `node --test tests/*.test.ts` — Expected: all pass.

### Task 2: Add Multiple Products uses the item-row module, with Per gram

**Files:**
- Modify: `saraappcms/src/utils/bulkProducts.ts`
- Test: `saraappcms/tests/bulk-products.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: `BulkRow extends ItemPart, TagDetails` (adds `labour_per_gram`); `blankRow`, `restoreRow`, `copyRow`, `isBlank`, `checkRows` (price checks from `itemProblems`), `rowPayload` (components from `itemComponents`), `previewBody`, `labourAtTodaysRate(row, rate, type: LabourType)`; re-exports `lessWeight`, `netWeight`, `blankSubItem`, `LabourType`, `SubItem`, `SubItemType`.

- [ ] **Step 1: Add tests** `a Per gram row sends a MAKING line with its rupees per gram`, `labour 0 sends no labour`, `restoreRow opens a draft saved before Per gram existed`, `labourAtTodaysRate gives rupees per gram from the % and today's rate`.
- [ ] **Step 2: Run** `node --test tests/bulk-products.test.ts` — Expected: new tests FAIL.
- [ ] **Step 3: Implement** in `bulkProducts.ts` on top of `itemRow.ts`.
- [ ] **Step 4: Run** `node --test tests/*.test.ts` — Expected: all pass.

### Task 3: Shared item table and sub-items table

**Files:**
- Create: `saraappcms/src/components/product-row/styles.ts` (`cell`, `tallCell`, `amount`, `head`, `headRight`, `inr`)
- Create: `saraappcms/src/components/product-row/ItemTable.tsx` (`Preview` type, `PreviewBody` type, `useRowPreview`, `ItemRow`, `RowPrice`, `ItemTable`)
- Create: `saraappcms/src/components/product-row/SubItemsTable.tsx`
- Modify: `saraappcms/src/pages/ProductBulkForm.tsx`

**Interfaces:**
- Produces:
  - `ItemTable({ rows, previews, problems, selectedKey, bodyOf(row) => PreviewBody | null, onSelect, onChange, onPreview, actions?: { canCopy; onCopy; onRemove }, tableRef?, onKeyDown? })` — header, rows, Total line, labour note and the selected row's `RowPrice`. Without `actions` there is no action column.
  - `SubItemsTable({ subItems, onChange(next: SubItem[]) })`
  - Labour Rate Type select with the three types; the labour box shows `%`, `₹` or `₹/g`.
- [ ] **Step 1:** Move the table, row, row price and sub-items code out of `ProductBulkForm.tsx` into these files; `ProductBulkForm` passes `bodyOf = (row) => previewBody(row, shared)` and the copy/remove actions.
- [ ] **Step 2: Type-check** `npx tsc -b` in `saraappcms` — Expected: no errors.
- [ ] **Step 3: Run** `node --test tests/*.test.ts` — Expected: all pass.

### Task 4: The Edit Product screen

**Files:**
- Create: `saraappcms/src/utils/productEdit.ts`
- Test: `saraappcms/tests/product-edit.test.ts`
- Rewrite: `saraappcms/src/pages/ProductForm.tsx`
- Modify: `saraappbackend/src/products/products.controller.ts` (`GET :id` also returns `facts`)

**Interfaces:**
- Consumes: Tasks 1-3.
- Produces:
  - `rowFromProduct(p: ApiProduct): { row: BulkRow; unfit: string | null; priced: boolean }`
  - `editPayload(row: BulkRow, original: BulkRow, opts: { writePrice: boolean; attributes: Record<string, string> }): Record<string, unknown>`
  - `editProblems(row: BulkRow, opts: { checkPrice: boolean; featuredElsewhere: number }): string[]`
  - `savedPreviewBody(p: ApiProduct, row: BulkRow): PreviewBody | null` (saved price details while the row is unchanged)

- [ ] **Step 1: Write the failing tests**: `rowFromProduct fills every box from the saved product`; `editPayload without a row change sends no price details, weights or unchanged tag details`; `editPayload after a row change sends gross, net and components`; `editPayload empties brand, category and description with null`; `editProblems checks the price only when it will be written`; `editProblems counts the homepage without this product`.
- [ ] **Step 2: Run** `node --test tests/product-edit.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `productEdit.ts`, then the screen in the order of the design (section 3): header, linked pieces box, locked / no-price note with "Change them here" / "Use these details for the price", `ItemTable` (one row, no actions), `SubItemsTable`, `ProductPhotos`, details grid (6 / 4 / 2 columns as Add Multiple Products; Category, Store and Recommended Products as `SearchableMultiSelect`; filter boxes after them), `PriceHistoryPanel`, Cancel / Save Product / Save & Approve for Barcode Outward. Saving: `editProblems`, confirm when an unfit row is rewritten, `PUT /admin/products/:id` with `editPayload`, then back to Products.
- [ ] **Step 4: Run** `node --test tests/*.test.ts` and `npx tsc -b` — Expected: pass, no errors.

### Task 5: Server Excel layout and download

**Files:**
- Create: `saraappbackend/src/imports/product-sheet.util.ts`
- Test: `saraappbackend/src/imports/product-sheet.util.spec.ts`
- Modify: `saraappbackend/src/imports/imports.service.ts` (`exportAll(ids?: string[])`, `PRODUCT_INCLUDE` with images, recommendations), `imports.controller.ts` (`POST export` with `product_ids`), `pricing-engine.service.ts` (`enrichProductsWithPricing` also returns `metal_rate`)

**Interfaces:**
- Consumes: Task 1 (server copy).
- Produces:
  - `PRODUCT_COLUMNS`, `SUB_ITEM_COLUMNS: Array<{ key; header; aliases?; readOnly?; help }>` in the order of design section 4
  - `LABOUR_TYPE_LABELS`, `SOLD_OUT_LABELS`, `PRODUCT_TYPE_LABELS`
  - `productCells(p: SheetProduct, ctx): Map<string, string>` (editable and read-only text values except prices) and `subItemLines(p: SheetProduct): Array<Map<string, string>>`
  - `buildWorkbook(products: SheetProduct[], ctx, prices: Map<string, PriceCells>, attributes: string[]): xlsx.WorkBook`
- [ ] **Step 1: Write the failing tests**: `productCells writes the screen's values`; `subItemLines lists LESS WT and named stones with Product ID`; `buildWorkbook has the four sheets, the headers in order and numbers as numbers`.
- [ ] **Step 2: Run** `vitest run src/imports/product-sheet.util.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**; `exportAll(ids)` loads products (all or the ids), prices them, returns `buildWorkbook(...)` as a buffer.
- [ ] **Step 4: Run** `vitest run src/imports` — Expected: pass.

### Task 6: Server upload reads the new layout

**Files:**
- Rewrite: `saraappbackend/src/imports/edit-plan.util.ts`
- Rewrite: `saraappbackend/src/imports/edit-plan.util.spec.ts`

**Interfaces:**
- Consumes: Tasks 1, 5.
- Produces:
  - `readEditSheets(book: xlsx.WorkBook): { products: SheetLines; subItems: SheetLines | null; oldLayout: boolean; unknown: string[] }`
  - `planEdit(file: { products: SheetLines; subItems: SheetLines | null }, ctx: ImportContext, products: CurrentProduct[], options: { canDelete: boolean; photos?: Map<string, number> }): EditRow[]` (same `EditRow` shape the CMS check page reads)
  - `ProductPatch { fields; metadata; removeMetadata; attributes; branchIds?; components?; images?: string[]; recommendedIds?: string[] }`; `PlannedProduct` gains `images?: string[]`, `recommendedIds?: string[]`
- [ ] **Step 1: Write the failing tests**: `an unchanged download has no changes`; `refuses the old layout`; `a changed HUID, labour type and website photo are listed old -> new`; `the Sub-items sheet replaces the sub-items, and no sheet keeps them`; `sub-item lines of a product not on the Products sheet give a warning`; `a tagged product cannot change metal, purity, gross or sub-item weights but can change labour`; `an unfit product cannot change its item columns`; `a new line becomes a new product with its sub-items, photos and recommended products`; `recommended Tag Nos must exist`; `the homepage allows 6`; `DELETE as before`.
- [ ] **Step 2: Run** `vitest run src/imports/edit-plan.util.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `vitest run src/imports` — Expected: pass.

### Task 7: Server saving, photo links and Undo

**Files:**
- Modify: `saraappbackend/src/imports/imports.service.ts`
- Test: `saraappbackend/src/imports/edit-write.spec.ts` (pure `patchData` and photo-link tests)

**Interfaces:**
- Consumes: Task 6.
- Produces: `planEditFile` reads both sheets and refuses the old layout; `processEdit` copies new web photo links into storage before saving (all or nothing); `write` replaces images and recommended products; the Undo snapshot includes recommended products and Undo puts them back.
- [ ] **Step 1: Write the failing tests**: `patchData replaces the photos, main first`; `patchData leaves photos alone when the patch has none`; `external photo links are replaced by stored links before saving`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `vitest run src/imports src/products` and `npx tsc --noEmit -p tsconfig.json` — Expected: pass, no errors.

### Task 8: Products page

**Files:**
- Modify: `saraappcms/src/pages/Products.tsx` (button "Excel Upload"; `excelDownload` for the table)
- Modify: `saraappcms/src/components/DataTable/DataTable.tsx`, `ExportMenus.tsx` (optional `excelDownload(rows)` replaces the Excel export; note under the buttons)
- Modify: `saraappcms/src/components/product-excel/EditProducts.tsx` (step 1 mentions Download on the Products page)

- [ ] **Step 1: Implement**; the products Download -> Excel posts the chosen rows' ids to `/admin/products/import/export` and saves `products-YYYY-MM-DD.xlsx`.
- [ ] **Step 2: Run** `npx tsc -b` and `node --test tests/*.test.ts` — Expected: no errors, all pass.

### Task 9: Check the work

- [ ] Server: `vitest run` (all unit tests) and `npx tsc --noEmit`.
- [ ] CMS: `node --test tests/*.test.ts`, `npx tsc -b`, `npx vite build`.
- [ ] Open the Edit screen and Add Multiple Products in a browser and compare with the mock.
- [ ] Excel round trip with the unit-tested workbook: download -> upload unchanged -> no changes.
