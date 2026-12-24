# Product screens in two sections, and the top bar when scrolling: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Edit Product and Add Multiple Products show their parts in two rounded sections (System details, Website & app); the dropdown box loses its clear-all ×; the top bar stays on top when a page scrolls.

**Architecture:** One `FormSection` part (icon, title, optional note, line) and two style strings (`partTitle`, `nextPart`) are shared by both screens. The photo block is split into `SystemPhotos` and `WebsitePhotos`; Price History becomes a part. The top bar fix is a z-order change in the app shell.

**Tech Stack:** CMS: React 19, Vite 8, Tailwind 4, lucide-react, node:test. Checks: Playwright with Chrome against the vite dev server, API answered with made-up data (outside the repo).

**Spec:** `docs/08-product-screen-sections/design.md`

## Global Constraints

- Only the CMS's existing tokens and classes (`bg-surface`, `border-fg/5`, `border-fg/10`, `rounded-2xl`, `text-heading`, `text-ink-400`, `cell`/`tallCell`). No new colours or fonts.
- Section titles: `System details` (lucide `Package`), `Website & app` (lucide `Globe`). Bulk note: `row {n}` or `row {n} • {Tag No}`, shown as `Website & app · row 2 • GBG-8621`.
- Boxes, labels, data and saving do not change. Locked price details lock only the item table and sub-items.
- Layers: top bar `z-30`; page content has no z-index of its own. Product table header stays `z-20`, popovers `z-40`, pop-up windows `z-50`.
- `src/utils/itemRow.ts` is not touched (it must stay identical to the server copy).

## Review Focus

- A product whose price details are locked: "Change them here" still works; photos and website details stay editable. (Task 3 check `locked product`.)
- A product with no price history: no Price History title and no empty line at the end of Website & app. (Task 3 check `no history`.)
- Add Multiple Products with several rows: the Website & app title, sub-items, photos and details follow the chosen row; a row without Tag No shows `row 2` only. (Task 4 check `row title follows the chosen row`.)
- A narrower window (1280 px): sections, the row price line and the details grid wrap without spilling out. (Task 5 screenshots.)
- Dark theme: section lines and titles stay visible. (Task 5 screenshots.)

---

### Task 1: Top bar above the page; no clear-all ×

**Files:**
- Modify: `saraappcms/src/App.tsx` (top header `z-10` -> `z-30`; content `p-6 relative z-10` -> `p-6 relative`)
- Modify: `saraappcms/src/pages/website/InquiriesInbox.tsx` (`lg:top-4` -> `lg:top-20`)
- Modify: `saraappcms/src/components/SearchableMultiSelect.tsx` (remove the box's `Clear all` × and `clearAll`; chip × and the list's "Clear all" link stay)
- Test: `harness/check-scroll.mjs`, `harness/check-screens.mjs` (outside the repo)

- [ ] **Step 1:** `check-scroll.mjs`: after `main.scrollTo(0, 60)` on `/products/bulk`, `elementFromPoint` in the top bar (x+120, x+400, x+900) is inside `main > header`; a `sticky top-0 z-20` probe goes under it; a `fixed inset-0 z-50` probe covers it.
- [ ] **Step 2:** Run `node check-scroll.mjs`. Expected: 4 FAIL (page title `H2` and the z-20 probe on top), pop-up PASS.
- [ ] **Step 3:** `check-screens.mjs` check `no clear-all`: on `/products/edit/p1` the Store box has a button `Remove SARA Gandevikar Jewellers - Gold Section` and no button named `Clear all` while the list is closed. Run: FAIL.
- [ ] **Step 4:** Make the three changes above.
- [ ] **Step 5:** Run both checks. Expected: all PASS. `npx tsc -b`, `npx oxlint` (no new warnings), `node --test tests/*.test.ts` pass.

### Task 2: Shared section parts

**Files:**
- Create: `saraappcms/src/components/product-row/FormSection.tsx`
- Modify: `saraappcms/src/components/product-row/styles.ts`, `saraappcms/src/components/ProductPhotos.tsx`, `saraappcms/src/components/PriceHistoryPanel.tsx`, `saraappcms/src/components/product-row/ItemTable.tsx`

**Interfaces:**
- Produces: `FormSection({ icon: LucideIcon; title: string; note?: string; children: ReactNode })`: a `<section>` named by its `<h3>` (`aria-labelledby`), card `bg-surface border border-fg/5 rounded-2xl`, title row with icon and a line under it; `note` is shown after the title as ` · {note}`.
- Produces: `partTitle` (title of a part, `<h4>`), `nextPart` (a part after the first one: line above it, `mt-5 pt-5 border-t border-fg/10`) in `styles.ts`.
- Produces: `SystemPhotos` / `WebsitePhotos({ photos: Photo[]; onChange: (change: (p: Photo[]) => Photo[]) => void; onBusy; onError; note? })` replacing `ProductPhotos` (`WebsitePhotos` only: `note`, photo URL box). Titles and hints unchanged; titles use `partTitle`.
- Produces: `PriceHistoryPanel({ productId: string; className?: string })`: a part (no card); renders nothing without history.
- RowPrice: `justify-between items-center`, last block right-aligned.

- [ ] **Step 1:** Make the changes; keep `ProductForm` and `ProductBulkForm` compiling by switching them to the new photo parts in place (layout comes in Tasks 3 and 4).
- [ ] **Step 2:** `npx tsc -b` and `npx oxlint`: no errors, no new warnings.

### Task 3: Edit Product in two sections

**Files:** Modify `saraappcms/src/pages/ProductForm.tsx`

Order (spec §3): Linked Barcoded Stock; `FormSection` System details [price notes, `fieldset disabled={locked}` (Items (1) + ItemTable, `nextPart` Sub-items), `nextPart` SystemPhotos]; `FormSection` Website & app [WebsitePhotos, `nextPart` details grid, `PriceHistoryPanel className={nextPart}`]. Sections `space-y-4`.

- [ ] **Step 1:** `check-screens.mjs` checks for `/products/edit/p1`: regions in order `System details`, `Website & app`; System details `h4`s in order `Items (1)`, `Sub-items of row 1 • GBG-8621&GBG-8622`, `Photo upload for system`; Website & app `h4`s `Photo upload for website`, `Price History` and the label `Name on website`; `dl[aria-label="Price of row 1"]` has `justify-content: space-between`.
- [ ] **Step 2:** Check `locked product` (2 metal lines): `Tag No, row 1` disabled; `Change them here` enabled inside System details; the system photo file input and `Name on website` enabled. Check `no history` (no changes): no `Price History`. Run: FAIL.
- [ ] **Step 3:** Rebuild the page.
- [ ] **Step 4:** Run the checks: PASS. tsc, oxlint, node tests pass.

### Task 4: Add Multiple Products in two sections

**Files:** Modify `saraappcms/src/pages/ProductBulkForm.tsx`

Order (spec §3): Same for all rows (unchanged); System details [Items (n) + Add 5 rows + Add row, ItemTable, `nextPart` Sub-items of row n, `nextPart` SystemPhotos `key={selected.key}`]; Website & app `note={row n[ • Tag No]}` [WebsitePhotos `key={selected.key}`, `nextPart` details grid unchanged]. No Price History.

- [ ] **Step 1:** `check-screens.mjs` checks for `/products/bulk`: `Same for all rows` before region `System details` before region `Website & app`; System details has `Add 5 rows`, `Add row`; title `Website & app · row 1`; no `Price History`. Check `row title follows the chosen row`: type `GBG-8621` in row 1, Enter, `GBG-9001` in row 2: titles `Website & app · row 2 • GBG-9001` and `Sub-items of row 2 • GBG-9001`; click row 1: `Website & app · row 1 • GBG-8621`. Run: FAIL.
- [ ] **Step 2:** Rebuild the page.
- [ ] **Step 3:** Run the checks: PASS. tsc, oxlint, node tests pass.

### Task 5: Look at it, then copy back

- [ ] **Step 1:** Screenshots: both screens at 1920 px light and dark, 1280 px light, and the top bar after scrolling. Compare with the two screenshots from chat.
- [ ] **Step 2:** Copy the changed files and this folder back to the computer (with change guards), run tsc and the node tests there, show `git diff --stat`. Not committed unless asked.
