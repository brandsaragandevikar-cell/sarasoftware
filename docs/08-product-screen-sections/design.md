# Edit Product and Add Multiple Products in two sections, and the top bar when scrolling

Date: 24 December 2026. Status: agreed in chat (the two screenshots, "Website & app · row 2 • GBG-8621", no clear-all ×, scroll fix).

## 1. What you asked for

1. **Edit Product** and **Add Multiple Products** are grouped into big rounded white sections, as in the two
   screenshots: **System details** (for the shop's own system) and **Website & app** (what customers see),
   with a thin line between the parts inside a section. The data in the screenshots does not matter;
   the boxes, the data and the saving stay as they are.
2. On Add Multiple Products the Website & app section says which row it is for:
   **Website & app · row 2 • GBG-8621**.
3. The Store and Recommended Products boxes have no **clear-all ×**; the × on each purple chip stays.
4. When the page is scrolled, the page title and boxes are drawn over the top bar (Super Admin, Clear table).
   The top bar must stay on top.

Why: staff see at a glance which details are for the shop and which the customers see.

## 2. Decisions

| Question | Decision |
|---|---|
| Price History on Add Multiple Products (in the screenshot) | Not shown: new products have no price history yet. |
| Category, Collection, Store boxes per row on Add Multiple Products (the screenshot shows the Edit kind) | Stay as today, with "Same for all". |
| Row number on Website & app (not in the screenshot) | Shown on Add Multiple Products: "Website & app · row 2 • GBG-8621". |
| Notes "Change them here" / "Use these details for the price" | At the top of System details, above Items. |
| Linked Barcoded Stock box | Stays above the two sections. |
| Row price line | Spread over the full width, Total with GST at the right end (as the screenshot). |
| "Clear all" link inside the open Store list | Stays (only the × on the box goes). |
| Locked price details | Still lock only the item table and sub-items; photos and details stay editable. |

## 3. The screens

**Edit Product**, top to bottom:

1. Back, Edit Product, subtitle; Linked Barcoded Stock (tagged products only).
2. **System details** (box icon): the price notes when they apply; **Items (1)**: table, Total, labour note,
   row price | line | **Sub-items of row 1 • Tag No** with Add sub-item | line | **Photo upload for system**.
3. **Website & app** (globe icon): **Photo upload for website** | line | the details (Name on website ...
   Recommended Products, then the category's filter boxes) | line | **Price History** (only when there is some).
4. Cancel, Save Product (and Save & Approve for Barcode Outward when it applies).

**Add Multiple Products**, top to bottom:

1. Back, title, subtitle, Clear table; **Same for all rows** (as today).
2. **System details**: **Items (n)** with Add 5 rows and Add row | line | **Sub-items of row n** | line |
   **Photo upload for system** (of the chosen row).
3. **Website & app · row n • Tag No**: Photo upload for website | line | the details with "Same for all".
4. Back to products, Save all.

Both screens use the CMS's own colours, so they work in light and dark theme.

## 4. The top bar

Cause: the top bar and the page content both have layer 10 (`z-10`), and the content comes later in the page,
so the browser draws it over the top bar. Fix: the content area loses its own layer and the top bar gets layer 30:
above the page and the product table's header (20), below lists that open over the page (40) and pop-up
windows (50). This is in the main layout, so every page is fixed. The Website inquiries panel, which stays in
view when scrolling, now stops just below the top bar instead of under it.

## 5. How it is built

- One section part (icon, title, line, optional note) used by both screens, so they always look alike.
- The photo block is split into "for system" and "for website", so each can sit in its own section.
- Price History is drawn as a part of the Website & app section.
- Checked in Chrome with made-up data: both screens in light and dark theme, and the top bar after scrolling
  (page title, a table header and a pop-up window).

## 6. Left to the builder

Spacing between parts, the size of the section titles and icons (from the screenshots).
