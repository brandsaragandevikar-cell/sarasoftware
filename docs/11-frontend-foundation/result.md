# Stage 1, frontend foundation: result

Date: 29 December 2026. Branch: `feat/frontend-foundation`. Only the CMS changed. In the backend there is one file with test
data, and the port can be set with `PORT` (3000 without it, as before). Prices, bill totals, GST, stock, the database, the website, the mobile app and the WhatsApp app are as before.

## What you will notice in the CMS

- **Messages** appear at the top right and go away by themselves; an error stays until it is closed. Before, a browser pop-up stopped the page
  until OK was clicked. The words are the same.
- **Questions** (delete, approve, reverse, reject) open in a window of the CMS. Escape and Cancel change nothing. In a red
  question the cursor stands on Cancel, so Enter from a barcode scanner deletes nothing.
- **More than 10 rows to delete:** type the number of rows, as before.
- **Balance payment:** one window with amount and payment mode, instead of two pop-ups where "UPI" was typed by hand. If the
  server refuses, the window stays open with what was typed. Two quick clicks pay once.
- **Weight correction in Barcode Dept:** net weight, gross weight and reason in one window.
- **Suppliers, Counters, Departments and Collections:** every box has a label, and an error stands under the box.
- **Dates and times** are always India time, also on a computer set to another time zone.
- **Login page:** the demo logins are only on a developer's PC, no longer in the live files.

## What developers use from now on

| For | Use |
|---|---|
| A message | `notify.done`, `notify.check`, `notify.error` in `src/utils/notify.ts` |
| A question | `askConfirm`, `askText` in `src/store/askStore.ts` |
| A small window of its own | `Dialog`, `DialogButtons` in `src/components/Dialog.tsx` |
| A form | `useZodForm` and the boxes in `src/components/form/`, rules in `src/utils/formSchemas.ts` |
| A date | `src/utils/date.ts` |

`alert`, `confirm` and `prompt` are refused by `npm run lint`, and a browser pop-up fails a browser test.

New libraries: `sonner`, `dayjs`, `react-hook-form`, `zod`, `@hookform/resolvers`, and `@playwright/test` for tests only.

## Checks

| Check | Result |
|---|---|
| CMS tests | 162 pass (138 before) |
| CMS browser tests (new) | 50 pass |
| Backend tests | 494 pass, as before |
| Backend tests on an empty test database | 32 pass (normally skipped) |
| Website tests | 55 pass, as before |
| Code check and live build | no errors |
| First load of the CMS | 238.4 KB, 11.9 KB more than before (limit 20 KB) |
| Demo logins in the live files | none |

The 20 tests for a real Meilisearch server were not run; they need such a server and nothing about search changed.

## Running the browser tests

Start Docker Desktop, then in `saraappcms`:

```
npm run test:e2e
```

It takes about half a minute. The tests make their own empty database in Docker and remove it afterwards. They never use
`saraappbackend/.env`, so they cannot reach the real database.

## Not done in this stage

- The large forms (product, bill, customer, users) still use their own code. They move to the new form parts when they are
  worked on next.
- The other libraries of the guide (ECharts, ExcelJS, jsPDF, date picker, Markdown) come when a screen needs one.
- The CMS menu takes half the width of a phone. That was so before and is a task for the layout stage.
