# Stage 1: Foundation for the CMS screens

Date: 29 December 2026. Status: **approved on 29 December 2026, with both suggestions of section 10. Nothing is built yet.**

Source: "SGJBP Frontend Library Architecture", version 1.0.0. You chose to keep the current base and work in stages.
This document covers Stage 1 only.

---

## 1. What you asked for

1. Bring the app in line with the architecture document.
2. Nothing that works today may break or stop.

Stage 1 lays the base for the later stages: automatic browser tests, one way to show messages, one way to show dates, and
one way to build forms.

## 2. Important problems found while preparing this

**Problem 1: the login page shows staff logins and passwords to everyone.** The box "Quick Demo Roles" fills in the login of
every role, Super Admin included. It is part of every build, so also of the live CMS. I did not try these logins on the live
site, so I do not know if they work there.

**Problem 2: the backend on this PC uses a cloud database.** `saraappbackend/.env` points to Supabase. A browser test that
used this backend would write test bills and products into that database. Section 6 prevents this.

**Problem 3: some dates follow the computer, not India.** The start time of a new rate and of a pricing rule is read in the
time zone of the computer. The "today" that is filled in for a purchase bill and a staff transfer is
yesterday's date between midnight and 5:30 am.

## 3. What changes, and what does not

| Part | Today | After Stage 1 |
|---|---|---|
| Messages | 141 browser pop-ups that stop the screen | Small notifications |
| Yes/No questions | 18 browser pop-ups | A dialog in the style of the CMS |
| Typed answers | 17 browser pop-ups | The same dialog, with a text box |
| Dates | Written in about 20 places, each in its own way | One helper, always India time |
| Forms | Each form has its own checks | Shared form parts; 4 small forms use them first |
| Browser tests | None | Login, roles, products and billing |
| Login page | Shows demo logins to everyone | Shows them only on a developer's PC |

**Not in Stage 1**

- Prices, bill totals, GST, stock and the database do not change.
- The website, the mobile app and the WhatsApp app do not change.
- Vite, Recharts, SheetJS and the current PDF and print functions stay.
- Limit on wrong passwords and secure cookies: Stage 2.
- Product, customer, bill and staff forms, and the simple tables: Stage 3.
- React DatePicker, React Markdown, jsPDF, ExcelJS, ECharts and shadcn/ui are not added. No screen needs them now
  (section 14 of your document).

**Stage 1 has failed if** a bill, price or stock number differs from today, a delete happens without a question, an error
message is missed because it disappeared, or a test writes to the cloud database.

## 4. Messages and questions

### 4.1 Notifications (library: Sonner)

They appear at the top right, below the top bar, in light and dark mode. The screen stays usable.

```
                                   +--------------------------------------+
                                   | (v) Invoice INV-WAG-00042 saved    x |
                                   +--------------------------------------+
                                   | (!) Balance payment failed         x |
                                   |     The amount is above the balance  |
                                   +--------------------------------------+
```

| Kind | Example | Closes |
|---|---|---|
| Done | "Invoice saved" | By itself after 4 seconds |
| Please check | "Enter a valid positive amount" | By itself after 6 seconds |
| Error | "Balance payment failed" | Only when the person closes it |

- The words stay the same, including the messages that come from the server.
- The same message twice shows once. This matters for repeated barcode scans.
- A notification never takes the cursor out of the barcode box.
- A list, such as "8 deleted, 2 could not be deleted", keeps its lines and stays until closed.

### 4.2 Questions (own dialog, no new library)

```
+--------------------------------------------------+
| Delete this product?                             |
| Are you sure you want to delete this product?    |
|                                                  |
|                         [ Cancel ]  [ Delete ]   |
+--------------------------------------------------+
```

- The button says what it does: "Delete", "Approve", "Undo", not "OK".
- For a delete, the cursor starts on Cancel. Escape is always the same as Cancel, as today.
- Deleting many table rows at once still asks you to type the number.
- After a sales return, the question about restocking gets two clear buttons: "Restock to counter" and "Keep for
  inspection". Escape means "Keep for inspection", as Cancel does today.

### 4.3 Questions with a typed answer

| Rule today, kept | Where |
|---|---|
| A reason is required | Return pieces to the counter (2 screens), reverse a bill, reverse a purchase, correct a weight, ask to delete a customer, stop a pricing rule |
| A reason is suggested and can be changed | Cancel a pending bill, Special-Day Billing on or off |
| A note is optional | Reject rates, reject a pricing rule, decide on a customer deletion request |

When a required reason is empty today, nothing happens and nobody is told why. The dialog will say "Please write a reason".

Two actions that ask several questions one after the other become one small form each:

- **Balance payment:** amount and payment mode (Cash, UPI, Card, Bank transfer) together. The mode is chosen, not typed.
- **Weight correction:** net weight, gross weight and reason together. Today a wrong entry such as "abc" is sent to the
  server; the form will stop it.

## 5. Dates and forms

### 5.1 Dates (library: Day.js)

One helper file, `saraappcms/src/utils/date.ts`, always in India time, whatever the computer is set to.

| Use | Looks like |
|---|---|
| Date | 29/12/2026 |
| Date and time | 29/12/2026, 2:05 pm |
| Today, for a date box | The date in India |
| Typed start time | Read as India time, sent to the server in UTC |

- The one visible change: seconds are no longer shown, and days and months always have two digits.
- The tables keep their own date code (`dateRanges.ts`). It already uses India time and has tests.
- The date boxes themselves stay as they are.

### 5.2 Forms (libraries: React Hook Form and Zod)

Shared parts: text box, text area, dropdown, and the error text below each box. The website already uses these libraries;
the CMS will use them in the same way.

They are used first in the 2 forms of section 4.3 and in 4 small forms without prices: **Collection, Supplier, Selling
Counter, Department**. The rules are the same as on the server, so nothing that can be saved today is refused. Phone and
GSTIN of a supplier stay free text, as today.

## 6. Browser tests (library: Playwright)

| Test | What it proves |
|---|---|
| Login | Right password opens the Dashboard, wrong password shows the error, Sign Out works |
| Roles | A Cashier does not see the staff pages, and the server refuses the request too |
| Products | Add, find, edit, delete; Cancel in the question keeps the product |
| Billing | A new bill shows the expected making charge, GST and total; a balance payment; cancelling a pending bill |
| Collections and Suppliers | Add, missing name shows the error, edit |

Barcode, selling counter and scheme screens get only a check that they open without an error. Their full tests come with
Stage 3.

**How the cloud database stays safe**

1. The tests start their own PostgreSQL in Docker, with its own port and no saved data. It is empty at every start.
2. The test refuses to start unless the database is on this PC **and** its name contains "test". Your pricing
   tests already check the name in this way.
3. The test backend runs on its own port, 3100. It can never reach a backend that is already running on port 3000.
4. Image storage, WhatsApp, payment, search and website settings are set to empty for the test backend. This is needed
   because the database library (Prisma) also reads `.env` by itself.
5. The tests upload no photos, because the backend would save them in the project folder.

One line in the backend changes for this: it will use the `PORT` setting, which it ignores today. The setting is already 3000
in `render.yaml` and on this PC, so nothing changes there.

**You need:** Docker Desktop running on the PC where the tests run. It is installed here, but it was not running today.

## 7. Approaches

**Order of work**

- **Tests first, then the changes (recommended).** The tests are written against the CMS as it is today and must pass before
  anything changes. Each later step must keep them passing. Only the way a test answers a pop-up changes in step 4; what it
  checks stays the same.
- All changes first, tests at the end: quicker to see something, but a mistake is found late.

**Questions**

- **Own dialog on the browser's `<dialog>` (recommended).** Keyboard and Escape work by themselves, it lies above the
  current windows, and it uses your colours.
- shadcn/ui, as in your document: brings a second set of styles and helper libraries for one dialog. Better decided in
  Stage 3 with the forms and tables.

**Tests**

- **Real backend with a throwaway database (recommended).** Tests the real bill calculation.
- Prepared answers in the browser: no Docker needed, but a changed bill calculation would not be noticed.
- A test database in the cloud: no Docker needed, but costs money and a wrong setting could reach real data.

## 8. Steps

Work happens on a new branch, `feat/frontend-foundation`, from the latest `main` of `saraSoftware`. Your photo-size changes
that are not committed yet stay as they are.

| Step | Work | Must be true before the next step |
|---|---|---|
| 1 | Demo logins only on a developer's PC | They are not in the live build files at all |
| 2 | Browser tests against today's CMS | All pass, run twice |
| 3 | Dates | Tests pass, also with the computer set to another time zone |
| 4 | Notifications and dialogs, one screen at a time: small screens first, Bills last | Tests pass after each screen |
| 5 | Shared form parts, then the forms | Tests pass |
| 6 | Full check and a list of what changed | Section 9 |

Every step is a separate commit, so any step can be taken back alone. Nothing goes live until you merge it.

New libraries in the CMS: `sonner` 2, `dayjs` 1, `react-hook-form` 7, `zod` 4, `@hookform/resolvers` 7, and for tests only
`@playwright/test` 1. Those that depend on React list React 19 as supported.

## 9. Done when

- [ ] All 494 backend, 138 CMS and 55 website tests still pass, and the new ones too.
- [ ] The CMS has no `alert`, `confirm` or `prompt` left, and the code check reports a new one.
- [ ] Every delete, reversal and approval still asks first, and Cancel changes nothing.
- [ ] The expected bill totals are the same before and after.
- [ ] Dates are the same on a computer set to another time zone.
- [ ] The first load of the CMS grows by 20 KB at most (compressed). Form libraries load only with pages that need them.
- [ ] Light mode, dark mode and phone width are checked for notifications and dialogs.
- [ ] The live build (`npm run build`) works.

## 10. Your decisions

| # | Question | My suggestion |
|---|---|---|
| 1 | May the demo logins disappear from the live login page? | Yes. Testers can still type them |
| 2 | May the browser tests need Docker Desktop on this PC? | Yes |

**Only you can do this:** check whether the logins shown on the login page work on the live CMS, and change those passwords if
they do. Please do not wait for Stage 1. Hiding the box is not enough, because the passwords stay in older versions of the code.

## 11. Left to the developer

File names and folders for the tests and form parts, the exact look within the current theme, how the test database is
started, and in which order the small screens are changed.
