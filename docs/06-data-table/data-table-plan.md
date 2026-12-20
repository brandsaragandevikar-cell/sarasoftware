# Reusable data table for the CMS: plan for your approval

Date: 20 December 2026. Status: **approved. Steps 1 to 4 are built and tested on 20 December 2026 (the first 8 pages). Step 5 is your check. Step 6, the other pages, starts after your OK.**

The suggestions in section 7 are used. Q3 (number of bills and customers) is still open.

---

## 1. What you asked for

One data table that all CMS pages use, so every table works in the same way.

| # | Your point | Today | Work |
|---|---|---|---|
| 1 | Date range on date columns | Missing | **New** |
| 2 | Sort every column up or down | Only some columns | **Improve** |
| 3 | Highest or lowest on number columns | Only by sorting | **New** |
| 4 | Search in every column | Missing | **New** |
| 5 | Hide columns | Done | Improve |
| 6 | Change column width, for this view only | Missing | **New** |
| 7 | Search the whole table, all pages | Partly. See section 2 | **Fix** |
| 8 | Print current page or all pages | Missing | **New** |
| 9 | Download as Excel, CSV, JSON and others | Only Excel | **New** |

## 2. Important problems I found today

Your CMS already has a small data table (`DataTable.tsx`). It is used on 8 pages. The other pages have their own simple tables.

**Problem 1: some pages do not load all the data.** Search, sort and download can only see what is loaded.

| Page | Loaded today |
|---|---|
| Jewellery Bills | Only the newest **50** bills |
| Gold SIP schemes | Only 50 schemes |
| Customers | Only the newest **100** customers |
| Stock & Trace | Only 200 pieces |
| Products | Up to 10,000 products |

If you have 500 bills and search for an old one, it is **not found**, and the page does not tell you why. This must be fixed first, or point 7 cannot work.

**Problem 2: some columns cannot be searched, sorted or downloaded.** For example Customer, Branch and Items on the Jewellery Bills page. You can see them, but the table does not know their value.

## 3. How it will look

```
+--------------------------------------------------------------------------------+
| [ Search the whole table...      ]   [Filters (2)] [Columns] [Print] [Download]|
| Bill date: Last 6 months  x   |   Bill total: 50,000 and more  x   | Clear all |
+-----------+--------------+----------------+-----------------+------------------+
| Bill no ^ | Date       v | Customer       | Bill total      | Status           |
| [search ] | [All dates v]| [search      ] | [min] - [max]   | [All         v]  |
+-----------+--------------+----------------+-----------------+------------------+
| ...                                                                            |
+--------------------------------------------------------------------------------+
| 1-10 of 84 found (500 in total)        Show [10 v]        < Page 1 of 9 >      |
| Total of 84 found:  Net weight 412.500 g    Bill total Rs 48,20,000            |
+--------------------------------------------------------------------------------+
```

The row with the column searches opens and closes with the **Filters** button, so the table stays clean.

## 4. How each function works

### 4.1 Date columns

| Group | Choices |
|---|---|
| Quick | Today, Yesterday, Last 7 days |
| Month | This month, Last month, Last 1 month, Last 3 months, Last 6 months |
| Year | Last 1 year, Last 5 years, This financial year, Last financial year (April to March) |
| Other | All dates, or your own From and To date |

- "Last month" means the full calendar month, for example 1 to 30 November. "Last 1 month" means from this day last month until today.
- Dates use Indian time, and the To date is included.

### 4.2 Number columns

- Sort lowest to highest, or highest to lowest.
- **Highest** or **Lowest** 10, 25, 50 or 100 rows.
- From and To, for example weight 2 to 5 g.

### 4.3 Text and choice columns

- Text columns have a search box.
- Columns with a few fixed values (Status, Branch, Category) have a list where you can tick one or more.
- Each column can also show only empty or only filled rows. This helps you find products without a purity or weight.

### 4.4 Sorting

- Click the column name: ascending, then descending, then off.
- Numbers sort as numbers and dates as dates. GER-9 comes before GER-10.
- Empty values are always last.

### 4.5 Search the whole table

- Searches all rows on **all pages**, also in hidden columns.
- Small and capital letters are the same. With several words, all of them must be found.
- All filters work together. The table always shows how many rows were found.

### 4.6 Columns

- Show, hide and change the order. "Show all" and "Reset" bring back the normal view.
- Drag the edge of a column to change its width. Double click sets the normal width.
- **Width is only for this view.** It is normal again when you open the page again.

### 4.7 Print

| Choice | What is printed |
|---|---|
| Current page | The rows you see now |
| All pages | All rows that match your search and filters |
| Selected rows | Only the ticked rows |

- Portrait or landscape. Hidden columns, buttons and checkboxes are not printed.
- The paper has the title, date and time, active filters, totals and page numbers. Column names repeat on every page.
- In the print window you can also choose **Save as PDF**.

### 4.8 Download

| Format | Use |
|---|---|
| Excel (.xlsx) | Weights and amounts are real numbers, dates are real dates |
| CSV | For other software. Opens correctly in Excel, also with Gujarati and Hindi text |
| JSON | For developers |
| PDF | Through Print, "Save as PDF" |
| Copy | Paste directly into Excel or WhatsApp |

- **Which rows:** if rows are ticked, only those. If not, all rows found by your search and filters. You can change it to Current page or Whole table before downloading.
- **Which columns:** only the visible ones, or all.
- Example file name: `jewellery-bills-2026-12-20.xlsx`.

## 5. Points I added

| Point | Why |
|---|---|
| Total row for weights and amounts | You see the total of the rows you found |
| Active filters shown above the table, with "Clear all" | You do not forget that a filter is on |
| First column and header stay visible when you scroll | Easier with many columns |
| Select this page, or select all found rows | Safe bulk work |
| Clear messages for loading, error and nothing found | An error no longer looks like an empty table |
| Protection against harmful formulas in downloads | Customer text that starts with `=` cannot run as a formula in Excel |
| Works with keyboard, in light and dark theme | Same as the other CMS pages |

**Not included now:** editing inside the table, grouping rows, charts, and scheduled reports by email. They can be added later.

## 6. Which pages change

| Step | Pages |
|---|---|
| **First** | The 8 pages that already use the data table: Products, Categories, Collections, Jewellery Bills, Customers, Users & Staff, Branches, Live Rates |
| **Second** | Stock & Trace, Purchase Inward, Barcode Dept, Selling Counter, Gold SIP reports, Suppliers & Counters, Website inquiries and content lists, Price Setup Report, Bill Check |
| **Also** | Products in Excel: download the old and new values of the overlapping products |
| **Not changed** | Small tables inside forms and pop-ups, such as bill items |

The buttons you use today on each page (edit, delete, bulk edit) stay the same.

## 7. Questions for you

If you agree with my suggestion, write "OK".

| # | Question | My suggestion |
|---|---|---|
| **Q1** | Hidden columns and column order: should the CMS remember them for the next visit? | Yes, on the same computer for the same user. Width is not remembered, as you asked |
| **Q2** | Who can download and print **customers** (names and phone numbers)? | Only Admin and Super Admin. Other tables: everyone who can open the page |
| **Q3** | About how many bills do you make in one year, and how many customers do you have? | A rough number is enough. It decides the method in section 8 |
| **Q4** | The Products download today also adds the old ERP columns (HUID, Tag No, Labour Amt). Remove them? | Yes. This old file is easily confused with "Download all products". Editing products stays in **Excel Download / Upload** |
| **Q5** | Should the website and mobile app get this table? | No, only the CMS. Their tables are small and for customers |
| **Q6** | All pages at once, or in two steps? | Two steps as in section 6, so you can check the first 8 pages before the others change |

---

## 8. How it will be built

### Libraries

| Library | Decision |
|---|---|
| TanStack Table 8 | **Already in your CMS. Keep it.** It supports sorting, filters, hiding, order, width, fixed columns and selection. Free (MIT) |
| SheetJS (`xlsx`) 0.20.3 | **Already in your CMS. Keep it** for Excel and CSV |
| The browser's own print | **Use it** for print and PDF. The Rs symbol and Gujarati text print correctly |
| AG Grid | Not needed. Very large, and some functions such as Excel export need a paid licence |
| jsPDF | Not needed. Its standard fonts do not have the Rs symbol |

So there is **nothing new to install**.

### Loading all rows

- The table loads all rows in parts and shows the progress, for example "Loading 1,000 of 2,400". Until it is finished, it says that search and totals are not complete.
- Customers, schemes and stock need a small backend change, so the pages can ask for the next part. Every branch and role limit stays as it is now.
- This is good for up to about 10,000 rows. If bills or customers will be much more (Q3), that table gets search, filter and sort on the server. The page looks the same for the user.

### Files

```
saraappcms/src/components/DataTable/
  DataTable.tsx      the table
  types.ts           what a column and a filter are
  ColumnFilter.tsx   text, number, date and choice filters
  ExportMenus.tsx    the Print and Download windows
  Popover.tsx        the small window under a button
  useColumnWidths.ts column widths for this view
  dateRanges.ts      the date choices
  filters.ts         filter and sort rules
  exportData.ts      Excel, CSV, JSON, copy
  printTable.ts      print layout
```

### Using it on a page

Each column says what type it is. The right filter, sorting, alignment, total and download format follow from that.

```tsx
<DataTable
  name="jewellery-bills"
  title="Jewellery Bills"
  data={bills}
  columns={[
    { id: 'number', header: 'Bill no', type: 'text', value: (b) => b.invoiceNumber },
    { id: 'date', header: 'Date', type: 'date', value: (b) => b.purchasedAt },
    { id: 'customer', header: 'Customer', type: 'text', value: (b) => b.customer?.fullName },
    { id: 'total', header: 'Bill total', type: 'money', value: (b) => b.totalAmount, total: true },
    { id: 'status', header: 'Status', type: 'choice', value: (b) => b.status },
  ]}
/>
```

Every column must have a value, so problem 2 cannot come back.

Also: `cell` (own look), `hidden` (off at first), `exportable: false` (never downloaded or printed), and for the table `actions` (buttons of a row), `onDeleteSelected`, `progress` (while loading) and `canExport`. Long lists are loaded with `utils/loadAll.ts`.

Deleting more than 10 rows at once asks the user to type the number, because deleting products in the CMS is permanent.

## 9. Work steps

| Step | Work | Finished when |
|---|---|---|
| **1. Table** | Sort, search, filters, columns, width, totals | All rules in section 4 are tested |
| **2. Download and print** | All formats and choices | The files open correctly and the printed pages are checked |
| **3. All rows** | Loading in parts, backend change | An old bill or customer is found by search |
| **4. First 8 pages** | Change them to the new table | Checked in a real browser, all old buttons work |
| **5. Your check** | You test and tell me what to change | You say OK |
| **6. Other pages** | The second group | Same checks |

**Tests:** 0, 1 and 10,000 rows, empty values, dates around midnight and 31 March / 1 April, Gujarati text, several filters together, hidden columns in print and download, bulk delete together with a filter, every role, and light and dark theme.

## 10. Going live

Deploy the backend first, then the CMS. The database, website and mobile app do not change.
