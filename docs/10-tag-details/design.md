# Tag details from the ERP in System details and in the product Excel

Date: 27 December 2026. Status: agreed in chat (sheet `all-products-2026-12-27.xlsx`, "Yes, start building").

## 1. What you asked for

1. The columns you moved in the Excel need no change in how they work.
2. The columns you added are kept with each product and shown in **System details**, below "Photo upload for system".
3. They are only for the shop. Nothing is added to the website or the mobile app.
4. Everything that works today keeps working.

## 2. Decisions

| Question | Decision |
|---|---|
| Tag Gen. Date and Tag Date | The same date. One box, "Tag Gen. Date", in System details; it leaves Website & app. The Excel column is "Tag Gen. Date"; older files with "Tag Date" still upload. |
| Image column | Left out (you removed it from the sheet). |
| Vch No, Vch Date, Center Name, Pcs, Labour Rate, Oth Gold Wt, Di. Pcs, Cost MRP, MRP | Typed or uploaded, information only. |
| Metal Amt | Calculated: Net Wt x Rate / g. Empty when there is no price, and for Purity Fixed. |
| Oth. Item Wt, Oth. Item Amt | Calculated: the total of the Stone and Other sub-items, LESS WT included. |
| Di. Wt, Di. Amt | Your typed or uploaded value until the product has a Diamond sub-item; from then on calculated from the Diamond sub-items (Live Rate). |
| Price | None of these details changes a price. The column "Labour" still sets the labour; "Labour Rate" is information. |
| Excel download | Columns in the order of your sheet. The upload reads columns by name, in any order. |
| Screens | Edit Product and Add Multiple Products. |
| Who sees them | Everyone who can open Edit Product: Super Admin, Admin, Product Manager. |

## 3. Approaches

- **With the product's other tag details (chosen).** HUID, Item and Counter Name are already kept this way, so saving,
  the check page, Undo and the public filter work without new parts, and the database does not change.
- A new database column per detail: needs a database change on the live server for details nothing searches or sorts.
- Extra sub-items or filter attributes: would reach the price or the website.

## 4. How they are kept

Under the ERP's column names, with two exceptions: `Di. Wt` and `Labour Rate` from the first ERP import are already read by
the website (diamond weight) and by Price Setup. Values typed or uploaded now are kept as `Tag Di. Wt` and
`Tag Labour Rate`, so they change neither. Until one is typed, the box shows the value of the first import.

## 5. Rules

- Number columns must hold a number of 0 or more; "1,250" and "₹ 1,250" are read as 1250.
- An Excel error such as `#N/A` saved by the ERP is shown as empty.
- In the Excel an empty cell keeps the value and CLEAR empties it, as for every column.
- Metal Amt, Oth. Item Wt and Oth. Item Amt are read only. Di. Wt and Di. Amt are ignored on upload for a product with a
  Diamond sub-item.
