# Product Excel download and upload

Date: 20 December 2026. Status: **built and tested on 20 December 2026. Live after you deploy the backend and the CMS.**

All six answers in section 6 were "OK", so it works as suggested there. Open it in the CMS: **Products > Excel Download / Upload**.

---

## 1. What you asked for

1. Download one Excel with the details of **all products in the CMS**.
2. Upload in two ways:
   - **A. Edit existing products:** download all products, change the Excel (edit, add, delete), upload it again. See which products overlap and how many, choose **replace** or **keep** for each one, then submit.
   - **B. Add new products only:** download the sample Excel, fill in new products, upload. Existing products are not touched. 300 products + 50 new = 350.

## 2. What we already have

| Your requirement | Today | Work needed |
|---|---|---|
| Download all products | Partly. The Export button gives the old Excel columns plus name, SKU, price and status. It is not safe to upload again | **New** |
| Download sample Excel | Done ("Download Template") | None |
| Add only new products | Done, with "Skip them" or "Report as errors" | Make it a clear separate option |
| Update existing products from Excel | Done ("Update them"), but for the whole file at once | Choose for each product |
| Number of overlapping products | Partly. Shows how many will be updated | Show clearly, with details |
| See old and new details of overlapping products | Missing | **New** |
| Choose replace or keep for each product | Missing | **New** |
| Delete products from Excel | Missing | **New** |
| Check the file before saving | Done | None |
| Save all or nothing | Done | None |
| Undo an upload | Missing. The old values are already saved, but there is no button | **New**, see question 5 |
| Making charge, diamonds and stones in the Excel | Only making charge %, and not for diamond products | **New** columns |

## 3. The new Bulk Import page

```
+----------------------------------+  +----------------------------------+
|  Edit existing products          |  |  Add new products                |
|                                  |  |                                  |
|  1. Download all products (346)  |  |  1. Download sample Excel        |
|  2. Change the Excel             |  |  2. Fill in the new products     |
|  3. Upload it here               |  |  3. Upload it here               |
+----------------------------------+  +----------------------------------+
```

### A. Edit existing products

After the upload, the page shows a check screen. **Nothing is saved yet.**

```
Products in file: 360
  New: 14   Overlapping with changes: 25   No change: 318   Delete: 2   Errors: 1

Overlapping products (25)        [Replace all]  [Keep all existing]

[x] Replace   GDR-31   Diamond Ring
      Net weight    0        ->  3.45
      Purity        (empty)  ->  18K
[ ] Keep      GER-404  22K Earring
      Name          22K Earring  ->  Earring

New products (14)                [x] Add all
Products to delete (2)           [ ] GC-12 Gold Chain   [ ] GC-15 Gold Chain

Submit: 25 replace, 14 add, 0 delete
```

- Overlapping means **the same SKU**. Only the details that differ are shown, old value and new value.
- You choose **Replace** or **Keep existing** for each product, or for all at once.
- Products without any difference are only counted, so the list stays short.
- Delete is never ticked for you. You tick each one, and confirm the number once more.
- After Submit you see a result: replaced, added, deleted, kept.

### B. Add new products

- The sample Excel stays as it is now.
- If an SKU already exists, that row is shown as "Already exists" and is **not added and not changed**.
- Only the new products are saved. The page shows the total before and after, for example 300 + 50 = 350.

### Possible double products

You uploaded different products with different Excel files, so the same item may be there twice with two SKUs. The check screen will also warn when a **new** product has the same name, metal, purity and weight as an existing product. It is only a warning; you decide.

## 4. The "all products" Excel

One row for each product, with the **current CMS values**.

| Group | Columns |
|---|---|
| Product | SKU, Name, Slug, Description, Short Description, Keywords, Category, Subcategory, Collection, Brand, Product Type, Is Coin, Status, Featured, Available At |
| Metal and weight | Metal, Primary Metal, Purity, Gross Weight, Net Weight, Diamond Weight |
| Price details (new) | Making Charge %, Making Rs per gram, Making fixed Rs, Diamond Quality, Stone Charge, Other Charge |
| Category details | For example Ring size |
| Action (new) | Empty = normal, DELETE = delete this product |
| For information only | Current Price, Number of Photos, Last Changed, Product ID |

The old ERP columns (labour amount, sales amount and others) stay saved with the product. They are not in this file, because they are not used for editing.

## 5. Rules that protect your data

| Situation | What happens |
|---|---|
| You upload the downloaded file without any change | 0 changes |
| A cell is empty | The old value stays |
| You want to make a value empty | Write `CLEAR` in the cell |
| You remove a row from the Excel | **The product is not deleted.** Only DELETE in the Action column deletes |
| The product was used in a bill, or has a tagged piece | It cannot be deleted. It can be made INACTIVE, which hides it from customers |
| Someone changed the product in the CMS after you downloaded the Excel | The check screen warns you, so newer work is not overwritten by mistake |
| Photos | Stay the same, unless you upload a ZIP with new photos |
| Web address (slug) | Stays the same, so old links keep working |
| A row has an error | It is not saved. The reason is shown, and you can download the list |
| Something fails while saving | Nothing is saved |

## 6. Questions for you

If you agree with my suggestion, write "OK".

| # | Question | My suggestion |
|---|---|---|
| **Q1** | When a product is deleted from Excel: remove it completely, or only hide it so it can be brought back? | **Hide it.** It disappears from the website, app and CMS list, and can be brought back |
| **Q2** | Who may delete products with Excel? | Admin and Super Admin. A Product Manager can add and edit, but not delete |
| **Q3** | If you change the **SKU** in the downloaded Excel: change the SKU of the same product, or treat it as a new product? | Change the SKU of the same product, and show it clearly on the check screen |
| **Q4** | For overlapping products, what should be selected at first: Replace or Keep existing? | **Keep existing.** Nothing is replaced until you choose it |
| **Q5** | Do you want an **Undo** button for the last upload? | Yes. It brings back the old values, removes the added products and brings back the deleted ones |
| **Q6** | Should the Excel have photo links? | No, only the number of photos. Photos are uploaded with a ZIP, as today |

---

## 7. How it will be built

- Same library as now: `xlsx` (SheetJS). Nothing new to install.
- The current import code is extended, not replaced. The current tests protect it.

| Address | Use |
|---|---|
| `GET /api/admin/products/import/export` | Excel with all products (new) |
| `GET /api/admin/products/import/template` | Sample Excel (as today) |
| `POST /api/admin/products/import/preview` and `POST /api/admin/products/import` | Add new products (as today) |
| `POST /api/admin/products/import/edit/preview` | Compare the edited Excel: old and new values (new) |
| `POST /api/admin/products/import/edit` | Save the chosen rows: replace, add, delete (new) |
| `GET /api/admin/products/import/last` | Number of products and the last upload (new) |
| `POST /api/admin/products/import/:id/undo` | Undo the last upload (new) |

- The server checks the file again at Submit. If a product changed after the check, nothing is saved and the page asks you to check again.
- The server also checks the delete permission and the "used in a bill" rule; it does not trust the page.
- No new database table. The upload history table already keeps the old values.
- Undo works for uploads made with this version or later, not for older uploads.
- Real database test: set `TEST_DATABASE_URL` to a test database and run `npx vitest run src/imports/imports-db.spec.ts`.
- After Submit, prices, search and the website update by themselves, as they do now.

## 8. Work steps

| Step | Work | Finished when |
|---|---|---|
| **1. Download** | Excel with all products, new price columns, Action column | Downloading and uploading again without a change shows 0 changes |
| **2. Compare** | Old and new values, possible double products, "changed after download" warning | Every type of change is shown correctly |
| **3. Choose and submit** | Replace or keep for each product, add, delete, result page | Only the chosen products change |
| **4. Undo** | Undo for the last upload | All products are exactly as before |
| **5. New page** | Two clear options, A and B | Checked in a real browser |

**Tests:** 346 and 5,000 products, diamond and silver products, special characters in SKU, SKU with zeros in front, Excel errors in cells, the same SKU twice in a file, two people uploading at the same time, a failure in the middle of saving, and the wrong role.

**Going live:** deploy the backend, then the CMS. The website and mobile app do not change. Take a database backup first.

## 9. How you will use it for your 346 products

1. Download all products.
2. Empty cells show what is missing: purity, weight, making charge, category.
3. Fill them in. I can help if you send me the file.
4. Upload it, check the differences, choose Replace, and Submit.
5. Products with metal, purity, net weight and a making charge then get a calculated price. For the others, use the Price Setup Report.

**Important:** if you plan to use this, wait before pressing Save in the **Price Setup Report**. It is easier to correct wrong weights and purities first.
