# Stage 1, frontend foundation: result

Date: 29 December 2026. Branch: `feat/frontend-foundation`. Only the CMS changed. In the backend
there is one file with test data, and the port can be set with `PORT` (3000 without it, as before). Prices, bill totals, GST,
stock, the database, the website, the mobile app and the WhatsApp app are as before.

## What you will notice in the CMS

- **Messages** appear at the top right and go away by themselves; an error stays until it is closed. Before, a
  browser pop-up stopped the page until OK was clicked. The words are the same. Also errors: a WhatsApp message that was not
  delivered, and a piece that is blocked because of its weight.
- **Questions** (delete, approve, reverse, reject) open in a window of the CMS. Escape and Cancel change nothing. A red question
  is answered with its button only, so a scan or Enter deletes, cancels or reverses nothing.
- **More than 10 rows to delete:** type the number of rows, as before.
- **Balance payment:** one window with amount and payment mode, instead of two pop-ups where "UPI" was typed by hand. If the
  server refuses, the window stays open with what was typed. Two quick clicks pay once. If the internet breaks before the
  answer comes, the CMS asks to check the balance first, because the payment may be saved already.
- **Weight correction in Barcode Dept:** net weight, gross weight and reason in one window.
- **Suppliers, Counters, Departments and Collections:** every box has a label, and an error stands under the box.
- **Dates and times** are always India time, also on a computer set to another time zone.
- **After a reversal:** if only putting the piece back in stock fails, the message says that the bill is reversed, and the list
  shows it.
- **Branch transfer:** starts at midnight in India on the chosen day. Before, it started at 5:30 am.
- **Customer exists already:** shown in yellow, not in green.
- **Login page:** the demo logins are only on a developer's PC, no longer in the live files. Since 31 December 2026 the setting
  `VITE_DEMO_LOGINS=on` in Render (`sara-cms`) shows them on the live page for the demo phase; see `saraappcms/.env.example`.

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
| CMS browser tests (new) | 60 pass |
| Backend tests | 494 pass, as before |
| Backend tests on an empty test database | 32 pass (normally skipped) |
| Website tests | 55 pass, as before |
| Code check and live build | no errors |
| First load of the CMS | 238.5 KB, 12 KB more than before (limit 20 KB) |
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
