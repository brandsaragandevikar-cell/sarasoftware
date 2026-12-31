# Dashboard: result

Date: 31 December 2026. Branch: `feat/import-through-cms`. **Not live.**

Pictures of the real page with sample numbers: `result-light.png`, `result-dark.png`.

## What was built

- **Server** (`saraappbackend/src/dashboard/`): two requests that only read, `GET /api/dashboard/overview?days=7|30|90|365` and
  `GET /api/dashboard/sales?range=1M|3M|6M|1Y`. They add everything up in the database and keep to the branches of the person.
- **CMS**: the new Dashboard (`src/pages/Dashboard.tsx`, cards in `src/components/dashboard/`), two new charts in
  `src/components/charts/Charts.tsx`, two new chart colours in `src/index.css`.
- **Quick actions**: `/invoices?new=1` and `/customers?new=1` open the window for a new bill or customer, once.
- "Gold rate trend" and "Products by category" have the same code as before. Their tests pass without a change.

## Who sees what

| Role | Dashboard |
|---|---|
| Super Admin, Admin | Everything, all branches |
| Supervisor | All branches, without Gold SIP and website enquiries (those pages are closed to a Supervisor too) |
| Branch Manager | Everything, only the assigned branches |
| All others | The Dashboard of before, with the new title and the quick actions they may use. The server refuses them the sales figures |

"Gold rate trend" is shown to the roles that can edit rates, as before. So an Admin does not see it.

## Checks

- Server: 625 unit tests, and 9 tests of these figures on a real empty database: each bill status, the Gold SIP part, bills
  around midnight, the branch limits, an empty shop. The same 9 pass with the database and the computer in other time zones.
- CMS: 201 unit tests and 101 browser tests; 17 of them are new, with 390, 820, 1280 and 1440 pixels in light and dark mode.
- Speed: with 30,000 bills and 60,000 items the server needs less than 0.1 second (on this PC).
- One old test (`e2e/screens.spec.ts`, Edit Product) looked for its product among the newest 100 only and failed when another
  test added 520 products at the same time. It searches for the product now.

**Not checked:** the figures with your real bills. No test touches the live database.

## Going live

The server first, then the CMS. In the other order the Dashboard says "The sales figures did not load" until the server is
there; everything else works. There is no change to the database.
