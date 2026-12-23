# Edit Product in the item-table layout, and a complete product Excel

Date: 23 December 2026. Status: design agreed (sub-items in Excel: option A, a second sheet).

## 1. What you asked for

1. **Edit Product** opens in the layout of your mock (the Add Multiple Products screen with one row),
   filled with the product's saved details, in the CMS's own fonts, colours and corner rounding.
   Every product opens this way, also from the Barcode Enrichment Queue.
2. **Products page**: the button "Excel Download / Upload" is called **Excel Upload**.
3. **Download** (right of the products table) gives an Excel with every detail of the Edit screen,
   and that Excel can be changed and uploaded again to update products.

Why: staff see and change a product in the same layout they use to add products, and change many
products at once in Excel.

## 2. Decisions

| Question | Decision |
|---|---|
| Rows on the Edit screen | One row. No "Same for all rows" box, no Add row, Add 5 rows, Copy row, Remove row or Clear table. |
| "Same for all" in the boxes | Not on the Edit screen: every box shows the product's own value. |
| Kept from today's Edit screen | Linked Barcoded Stock box, "Save & Approve for Barcode Outward" (when they apply), filter boxes such as Ring size, several stores per product (a dropdown with ticks), Price History. |
| Opening and saving | Never changes a price. Price details are written only when the item row or a sub-item changed. |
| Labour saved per gram | A third Labour Rate Type: **Per gram** (also on Add Multiple Products). |
| Stone or other charge without a name | Shown as a sub-item named STONE or OTHER. |
| Less weight that no sub-item explains | Shown as a sub-item "LESS WT" (Other, Less from net ticked, no amount), so Net Wt stays as saved. |
| Price details the table cannot show (two metal lines, labour in two parts, a % labour on a stone, ...) | The row is locked with a note; they stay as they are. "Change them here" unlocks it; saving then rewrites them as the table shows. |
| No price details saved yet (Price on request) | The price columns stay empty with a note; "Use these details for the price" saves them from the row. |
| Sub-items in Excel | A second sheet **Sub-items**, one line per sub-item with its Tag No (option A). |
| Which rows the Excel has | The rows chosen in the Download window (selected, all found, page, whole table). |
| Excel option in the Download window | Gives the complete product Excel. CSV, JSON and Copy stay as they are. |
| "Download all products" on the Excel page | Gives the same complete Excel. |
| "Add new products" sample Excel | Stays as it is. |
| An Excel in the old layout uploaded to Edit existing products | Refused with "Download it again" (it would otherwise change prices in an old way). |

## 3. The Edit screen

Order, top to bottom (as the mock):

1. Back, **Edit Product**, "Add detailed product specs and component pricing."
2. Linked Barcoded Stock (only for tagged products).
3. Note when the price details are locked or not saved yet.
4. **Items (1)**: the item table (Tag No / SKU ... Total + GST), the Total line, the labour note and the
   price of the row step by step.
5. **Sub-items of** *Tag No*: the sub-items table and Add sub-item.
6. **Product Photos**: Photo upload for system and Photo upload for website.
7. The details: Name on website, Counter Name, Tag Date, Product Type, Brand, Category, Collection,
   Store, Status, Show on website / app, When sold out, Short Description, Search Keywords, Homepage,
   Recommended Products, then the category's filter boxes.
8. **Price History**.
9. Cancel, Save Product (and Save & Approve for Barcode Outward when it applies).

The live price uses the saved price details while the row is unchanged, so the screen always shows the
real price; after a change it shows the new price.

Saving sends only: the shown details, the tag details that changed, and the price details and weights
when the row changed. Long description, slug and other ERP details are never touched.

## 4. The Excel

### Sheet "Products": one line per product

| Column | Changed by upload |
|---|---|
| Action | DELETE deletes the product (as today) |
| Tag No / SKU, HUID, Item, Sub Item Name, Size, Design Code | yes |
| Metal, Purity, Gross Wt | yes |
| Less Wt, Net Wt, Rate / g | read only |
| Labour Rate Type (% of Amount, Fixed, Per gram), Labour | yes |
| Labour Amt, Other Amt, Total (no GST), GST, Total + GST | read only |
| Name on website, Counter Name, Tag Date, Product Type, Brand | yes |
| Category, Subcategory, Collection, Store (codes), Status | yes |
| Show on website / app, When sold out, Short Description, Search Keywords, Feature on homepage | yes |
| Recommended Products (Tag Nos), System Photos, Website Photos (links, main first), Description | yes |
| Attribute: ... (filters such as Ring size) | yes |
| Slug, Last Changed, Product ID | read only; Last Changed and Product ID connect the line to its product |

### Sheet "Sub-items": one line per sub-item

Tag No / SKU, No., Type (Stone, Diamond, Other), Item Name, Diamond Quality, Less from net (Yes/No),
Weight, Unit (read only), Amount ₹, Labour ₹, Product ID.

### Rules

- On the Products sheet an empty cell keeps the value, CLEAR empties it (as today).
- The Sub-items sheet is the complete list: for every product in the file, its sub-items become the
  lines with its Product ID (or Tag No for a new product). No Sub-items sheet: sub-items stay as they are.
- Read-only columns are recalculated from the Live Rates; changing them changes nothing.
- The check page shows old -> new for every changed detail before anything is saved; Undo puts back
  everything, also stores, photos and recommended products.
- A tagged product's metal, purity and weights are changed in the Barcode Department (as today).
- A product whose price details the table cannot show: its item columns and sub-items cannot be changed
  by Excel; the check page says so.
- A line without a Product ID and with a new Tag No adds a product; it needs Item or Name, Purity and
  Gross Wt, like a row on Add Multiple Products.

## 5. How it is built

- **One item-row file** holds the item math: weights, labour, sub-items, the price details made from a
  row, the checks, and how a saved product becomes a row. It is kept in the CMS and in the server; a test
  fails when the two copies differ. So the Edit screen, Add Multiple Products and the Excel always agree.
- The Edit screen is built from the same parts as Add Multiple Products (item table, row price,
  sub-items table, photos) and the same box styles, so both always look alike.
- The server makes the Excel and reads it back with the same code, so a downloaded file always uploads
  cleanly.

## 6. Left to the builder

Labels of notes and buttons, how a sub-item change is written on the check page, the order of the
"How to fill" sheet.
