# Stage 1, Foundation for the CMS screens: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The CMS gets browser tests, one way to show messages and questions, one way to show dates, and shared form parts, while everything that works today keeps working.

**Architecture:** Browser tests come first and run against today's CMS with its own throwaway backend and database. Then dates, messages, questions and forms move to small shared modules (`utils/date.ts`, `utils/notify.ts`, `store/askStore.ts`, `components/form/`), one group of screens per commit, with the browser tests passing after each group.

**Tech Stack:** React 19, Vite, Tailwind 4, zustand, node:test. New: sonner 2, dayjs 1, react-hook-form 7, zod 4, @hookform/resolvers 7, @playwright/test 1. Tests: Docker, PostgreSQL 15.

**Spec:** `docs/11-frontend-foundation/design.md`

## Global Constraints

- Prices, bill totals, GST, stock and the database schema do not change. No change in website, mobile app or WhatsApp app.
- Vite, Recharts, SheetJS and the current PDF and print code stay. No library is added other than the six above.
- The words of messages stay the same, including messages from the server.
- Nothing that can be saved today is refused by a form.
- A test never uses `saraappbackend/.env`, port 3000 or port 5173. Backend 3100, CMS 4173, database 127.0.0.1:54329.
- Branch `feat/frontend-foundation` from `sarasoftware/main`. One commit per task or screen group. Always `git add` with file names, never `-A`: three photo-size files in `saraappbackend/src/storage/` belong to the owner and stay uncommitted. Nothing is pushed without the owner's yes.
- Passwords are never printed in logs, reports or commits.

**"All checks"** in the steps below means, from the repo folder; independent ones may run at the same time:

| Where | Command | Passes when |
|---|---|---|
| `saraappcms` | `npm test` | 138 old tests and the new ones pass |
| `saraappcms` | `npm run lint` | no errors |
| `saraappcms` | `npm run build` | builds |
| `saraappcms` | `npm run test:e2e` (from Task 2) | all pass |
| `saraappbackend` | `npm test` (Tasks 2 and 10 only) | 494 pass |

## Review Focus

- A photo finishes uploading while "Remove this row?" is open. A browser pop-up froze the page, a dialog does not: the photo must stay. (Task 5)
- A barcode scanner sends Enter while a delete question is open: nothing may be deleted. (Task 4)
- The browser's Back button, or the end of the login, while a question is open: it counts as Cancel, the action is not sent. (Task 4)
- The server refuses a balance payment: the window stays open with the typed amount, and a second click while saving does not pay twice. (Task 9)
- A long server message with several lines on a phone: readable, and it can be closed. (Task 4)

---

### Task 1: Demo logins only on a developer's PC

**Files:**
- Create: `saraappcms/src/config/demoLogins.ts`, `saraappcms/src/components/DemoLogins.tsx`, `saraappcms/scripts/first-load-size.mjs`
- Modify: `saraappcms/src/config/rolePermissions.ts`, `saraappcms/src/pages/Login.tsx`, `saraappcms/package.json`
- Test: `saraappcms/tests/demo-logins.test.ts`

**Interfaces:**
- Produces: `DEMO_LOGINS: Record<Exclude<CmsRole, 'VIEWER'>, { identifier: string; secret: string }>`; `DemoLogins({ onPick }: { onPick: (login: { identifier: string; secret: string; label: string }) => void })` as default export; npm script `test` = `node --test tests/*.test.ts`.

- [ ] **Step 1:** Create the branch. Run `npm run build`, then write `first-load-size.mjs`: it adds up the gzip size of every `.js` and `.css` named in `dist/index.html` and prints one line, `First load: <n> KB`. Note the number here: **before = 226.5 KB**.
- [ ] **Step 2: Failing test**

```ts
const read = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
it('keeps the demo logins in one file', () => {
  for (const { identifier, secret } of Object.values(DEMO_LOGINS))
    for (const file of allSourceFiles().filter((f) => !f.endsWith('demoLogins.ts')))
      assert.ok(!hasLogin(readFileSync(file, 'utf8'), identifier, secret), file); // name the file only, never the login
});
it('loads them only in development', () => {
  assert.match(read('pages/Login.tsx'), /import\.meta\.env\.DEV\s*\?\s*lazy\(\(\) => import\('\.\.\/components\/DemoLogins'\)\)\s*:\s*null/);
});
```

- [ ] **Step 3:** Run `npm test`. Expected: FAIL, `demoLogins.ts` not found.
- [ ] **Step 4:** Move `demoIdentifier` and `demoSecret` out of `RolePermissionSpec` and all its entries into `DEMO_LOGINS`. Move the "Quick Demo Roles" box and the filled-in note from `Login.tsx` to `DemoLogins.tsx`, looks unchanged. `Login.tsx` keeps the picked `label` for the button "Sign In as ...". Its placeholder `admin@sara.com` is a real login name and becomes `name@sara.com`.
- [ ] **Step 5:** Run `npm test`, `npm run lint`, `npm run build`. Then search `dist/` for every value of `DEMO_LOGINS`, printing only file names. Expected: no file. Open `npm run dev`: the box is there and fills the form.
- [ ] **Step 6:** Commit: `Login page: demo logins only on a developer's PC`.

### Task 2: Browser tests against today's CMS

**Files:**
- Create in `saraappcms/`: `playwright.config.ts`, `tsconfig.e2e.json`, `e2e/support/safety.mjs`, `e2e/support/start-backend.mjs`, `e2e/support/stop-database.mjs`, `e2e/support/app.ts`, `e2e/support/popups.ts`, `e2e/login.spec.ts`, `e2e/roles.spec.ts`, `e2e/products.spec.ts`, `e2e/billing.spec.ts`, `e2e/masters.spec.ts`, `e2e/screens.spec.ts`
- Create: `saraappbackend/test/e2e-fixtures.mjs`
- Modify: `saraappbackend/src/main.ts` (port), root `.gitignore`, `saraappcms/package.json`
- Test: `saraappcms/tests/e2e-safety.test.ts`

**Interfaces:**
- Produces:
  - `assertTestDatabase(url: string): void`, throws unless the host is `localhost`, `127.0.0.1` or `[::1]` **and** the database name contains "test".
  - `testEnv(envFiles: string[], values: Record<string, string>): Record<string, string>`, every setting name found in the given env file texts, set to `''`, then `values` on top.
  - `signIn(page, who: 'admin' | 'manager' | 'cashier'): Promise<void>`; `field(scope: Locator, label: string): Locator`, the box inside the parent of the label with that text (labels of the bill window are not linked to their boxes).
  - `answer(page, action: () => Promise<void>, reply: { yes: boolean; text?: string }): Promise<string>`, does the action, answers the question, returns its text; `message(page, action): Promise<string>`, does the action, returns the message; `payBalance(page, action, amount: string, mode: string): Promise<string>`. All three handle the browser pop-ups **and**, from Task 4 on, the new ones.

- [ ] **Step 1: Failing test for the safety rules**

```ts
it('accepts only a test database on this PC', () => {
  assert.doesNotThrow(() => assertTestDatabase('postgresql://u:p@127.0.0.1:54329/sara_test'));
  assert.throws(() => assertTestDatabase('postgresql://u:p@127.0.0.1:5432/sara_jewellers'));
  assert.throws(() => assertTestDatabase('postgresql://u:p@db.example.com:5432/sara_test'));
  assert.throws(() => assertTestDatabase('postgresql://u:p@db.example.com:5432/postgres?host=127.0.0.1&x=test'));
});
it('empties every setting of the env files', () => {
  assert.deepEqual(testEnv(['# note\nSTORAGE_BUCKET=live\nDATABASE_URL="x"'], { DATABASE_URL: 'y' }), { STORAGE_BUCKET: '', DATABASE_URL: 'y' });
});
```

- [ ] **Step 2:** Run `npm test`, expected FAIL; write `safety.mjs`; run again, expected PASS.
- [ ] **Step 3: Backend port.** In `main.ts`: `const port = Number(process.env.PORT) || 3000;`, used by `listen` and the two log lines.
- [ ] **Step 4: `start-backend.mjs`**, in this order:
  1. `docker info` fails: print `Please start Docker Desktop, then run the tests again.` and exit 1.
  2. Remove an old container `sara-e2e-db`; start `postgres:15` under that name with `--rm`, `--tmpfs /var/lib/postgresql/data`, port `127.0.0.1:54329`, database `sara_test`; wait for `pg_isready`.
  3. Environment = `testEnv` of `saraappbackend/.env` and `.env.example`, plus `NODE_ENV=test`, `PORT=3100`, `DATABASE_URL`, `SEED_ADMIN_PASSWORD` (from `E2E_PASSWORD`), `PRICING_WORKER=off`, `SEARCH_WORKER=off`. Needed because Prisma reads `.env` by itself. Call `assertTestDatabase` before anything connects.
  4. `prisma migrate deploy`, `node prisma/seed.ts`, `node test/e2e-fixtures.mjs`.
  5. `tsc -p tsconfig.build.json --outDir .e2e-dist --incremental false`, then `node .e2e-dist/main`. Not `dist`, because a running `start:dev` uses it.
- [ ] **Step 5: `e2e-fixtures.mjs`** adds what the CMS cannot make in a few clicks: customer `E2E Pending` (`+919800000001`) and the bill `E2E-PENDING-1`, status `PENDING`, `is_finalized: false`, `finalized_at: null`, in the branch of the seeded manager, with one item and no piece. It calls `assertTestDatabase` itself, because started alone it would read `.env`.
- [ ] **Step 6: `playwright.config.ts`:** Chromium, 6 workers (each test file changes only its own data), no retries, locale `en-IN`, time zone `Asia/Kolkata`, trace kept on failure. `process.env.E2E_PASSWORD ??= randomUUID()`. Two `webServer` entries, `reuseExistingServer: false`: `node e2e/support/start-backend.mjs` (waits for `http://127.0.0.1:3100/api/docs`, 3 minutes) and `vite build --outDir .e2e-dist && vite preview --outDir .e2e-dist --host 127.0.0.1 --port 4173 --strictPort` with `VITE_BACKEND_URL=http://127.0.0.1:3100`. `globalTeardown` removes the container. Script `test:e2e` = `playwright test`. Ignore `.e2e-dist/`, `test-results/`, `playwright-report/`.
- [ ] **Step 7: The tests**

| File | Test | Asserts |
|---|---|---|
| login | right password | "Dashboard & Role View" is visible; Sign Out in "My account" returns to "Sign In" |
| login | wrong password | "Invalid credentials" is visible, still on the login page |
| login | no demo logins | "Quick Demo Roles" is not on the page |
| roles | cashier | no link "Users & Staff"; `/users` ends on `/`; `GET /api/admin/users` with the cashier's token gives 403 |
| products | add, find, edit | Tag No `E2E-1`, Item `Test Ring`, 22K, gross 10, labour 10 %, category Rings: "1 product saved."; found by search; new Item name is still there after a reload |
| products | delete | "Cancel" keeps `E2E-1`; "Delete" removes it |
| billing | new bill (manager) | default item, 10 g of 22K: `Making ₹8,520`, `Total ₹81,906`. Saved as split payment, Cash 50,000. From the API: `gstAmount` 2386, `totalAmount` 81906, `balanceDue` 31906, status `PARTIALLY_PAID` |
| billing | balance payment | button `Pay Balance (₹31,906)`; pay 31,906 by Cash; the button is gone and the status is `PAID` |
| billing | cancel a pending bill | `E2E-PENDING-1`: answering "no" keeps `PENDING`; answering "yes" gives `CANCELLED` |
| masters | collection and supplier | add; an empty name does not save; the collection can be edited |
| screens | every address in `App.tsx` (admin) | the page heading is visible, no page error and no browser error message in the console |

- [ ] **Step 8:** Run `npm run test:e2e` twice. Expected: all pass both times, with no change to the CMS. If an expected figure differs, stop and find out why; never adjust the figure to the screen. The figures come from `price-kernel.ts` with the seeded rate of ₹71,000 for 10 g, 12 % making and 3 % GST.
- [ ] **Step 9:** All checks. Commit: `Browser tests for login, roles, products and billing`.

### Task 3: Dates

**Files:**
- Create: `saraappcms/src/utils/date.ts`, `saraappcms/tests/date.test.ts`, `saraappcms/e2e/dates.spec.ts`
- Modify: `chartData.ts`, `Charts.tsx`, `PriceHistoryPanel.tsx`, `RateRequests.tsx`, `ProductExcel.tsx`, `EditProducts.tsx`, `Branches.tsx`, `Customers.tsx`, `LiveRates.tsx`, `PurchaseInwards.tsx`, `SchemeReports.tsx`, `StockLedger.tsx`, `Users.tsx`, `BillCheckPanel.tsx`, `PriceSetupPanel.tsx`, `RulesPanel.tsx`, `GoldRateTablePanel.tsx`, `InquiriesInbox.tsx`, `ResourceManager.tsx`

**Interfaces:**
- Produces, with `type When = string | number | Date | null | undefined`: `showDate(when: When): string`, `showDateTime(when: When): string`, `showDayMonth(when: When): string`, `showDayMonthTime(when: When): string`, `indiaDay(when?: string | number | Date): string` (default now), `indiaInputToIso(value: string): string`.

- [ ] **Step 1: Failing test**

```ts
process.env.TZ = 'America/New_York'; // first line: the computer is not in India
const t = '2026-12-31T19:05:00.000Z'; // 1 January 2027, 12:35 am in India
assert.equal(showDate(t), '01/01/2027');
assert.equal(showDateTime(t), '01/01/2027, 12:35 am');
assert.equal(showDayMonth(t), '1 Jan');
assert.equal(showDayMonthTime(t), '1 Jan, 12:35 am');
assert.equal(indiaDay(t), '2027-01-01');
assert.equal(indiaInputToIso('2027-01-15T10:00'), '2027-01-15T04:30:00.000Z');
for (const nothing of [null, undefined, '', 'abc']) assert.equal(showDate(nothing), '-');
```

- [ ] **Step 2:** Run, expected FAIL. Install `dayjs`. Implement with the `utc` plugin and a fixed offset of 330 minutes (India has no summer time). Import it as `dayjs/plugin/utc.js`, which works in Vite and in node. Run, expected PASS.
- [ ] **Step 3: Failing browser tests**, time zone `America/New_York`: (a) with the browser clock at `2026-12-31T19:00:00Z`, "New Purchase Inward" suggests the bill date `2027-01-01`; (b) a rate planned for `2027-01-15T10:00` sends `effective_from` `2027-01-15T04:30:00.000Z` (catch the request, do not let it reach the server).
- [ ] **Step 4:** Replace in the files above: `toLocaleString` and `toLocaleDateString` of dates by the matching function; "today" in `Branches`, `PurchaseInwards`, `BillCheckPanel`, `EditProducts` (file name) and `ResourceManager` by `indiaDay()`; typed start and end times in `LiveRates` and `RulesPanel` by `indiaInputToIso`; the day key in `goldRateTrend` by `indiaDay`. Not touched: `components/DataTable/`, `itemRow.ts`, `productExcel.ts`, and `toLocaleString` of numbers.
- [ ] **Step 5:** `grep -rnE "new Date\([^)]*\)\.toLocale|toISOString\(\)\.slice" src` shows only the files that are not touched. All checks. Commit: `Dates: always India time, one helper`.

### Task 4: Notifications, question dialog, and the first screens

**Files:**
- Create in `saraappcms/src/`: `utils/notify.ts`, `store/askStore.ts`, `components/Dialog.tsx`, `components/AskDialog.tsx`, `components/Notices.tsx`
- Modify: `App.tsx`, `components/DataTable/DataTable.tsx`, `utils/deleteMany.ts`, `pages/Categories.tsx`, `pages/Collections.tsx`, `e2e/support/popups.ts`
- Test: `tests/notify.test.ts`, `tests/ask.test.ts`, `e2e/questions.spec.ts`

**Interfaces:**
- Produces:

```ts
// notify.ts
export const notify: { done(text: string): void; check(text: string): void; error(err: unknown, fallback?: string): void };
export const noticeOptions: (kind: 'done' | 'check' | 'error', text: string) => { id: string; duration: number };
// askStore.ts
export interface Question { title: string; text?: string; yes: string; no?: string /* 'Cancel' */; danger?: boolean }
export interface TextQuestion extends Question { label: string; start?: string; required?: boolean; mustEqual?: string }
export function askConfirm(q: Question): Promise<boolean>;
export function askText(q: TextQuestion): Promise<string | null>; // trimmed; null = cancelled
export function cancelQuestions(): void;
// Dialog.tsx: the browser's <dialog>, opened with showModal()
export function Dialog(p: { title: string; onCancel: () => void; children: ReactNode }): JSX.Element;
```

- [ ] **Step 1: Failing unit tests**

```ts
assert.deepEqual(noticeOptions('done', 'Saved'), { id: 'done:Saved', duration: 4000 });
assert.equal(noticeOptions('check', 'x').duration, 6000);
assert.equal(noticeOptions('error', 'x').duration, Infinity);
// ask: questions wait for each other, answers go to the right one
const first = askConfirm({ title: 'A', yes: 'Yes' });
const second = askText({ title: 'B', yes: 'Yes', label: 'Reason' });
cancelQuestions();
assert.equal(await first, false);
assert.equal(await second, null);
```

- [ ] **Step 2:** Run, expected FAIL. Install `sonner`. Implement `notify.ts` and `askStore.ts` (zustand list, the first question is shown). `notify.error` shows `err.message` for an `Error`, the text for a string, else `fallback` or "The request failed". Run, expected PASS.
- [ ] **Step 3:** Build the components. `Notices`: Sonner's `Toaster`, top right, 72 px from the top (also on a phone), theme from `themeStore`, colours from `index.css`, close button on every notice, line breaks kept, long text scrolls inside the notice. `AskDialog`: first focus on the text box, else on Cancel when `danger`, else on the yes button. Required and empty: "Please write a reason". `mustEqual` differs: "The number is not the same". Both keep the dialog open. Escape = the "no" button. A change of page address and unmount call `cancelQuestions()`. Put `<Notices />` and `<AskDialog />` once in the signed-in part of `App.tsx`.
- [ ] **Step 4: Failing browser tests** in `questions.spec.ts`: Enter in a delete question deletes nothing; Escape deletes nothing; the browser's Back button while a delete question is open closes it and sends no `DELETE`; an error notice is still there after 8 seconds and closes with its button; a 12-line error at 375 px width stays inside the screen; the page behind a question cannot be clicked.
- [ ] **Step 5:** Change the five files using the two tables in the appendix. Teach `popups.ts` the new dialog and notices next to the browser pop-ups. Run all checks; look at notices and dialogs in light, dark and phone width.
- [ ] **Step 6:** Commit: `Notifications and question dialog, first in Categories, Collections and tables`.

### Task 5: Messages and questions in products and website screens

**Files:** Modify `Products.tsx`, `ProductForm.tsx`, `ProductBulkForm.tsx`, `EditProducts.tsx`, `ProductExcel.tsx`, `Recommendations.tsx`, `website/ResourceManager.tsx`. Test: `e2e/products.spec.ts`.

**Interfaces:** Consumes `notify`, `askConfirm` from Task 4.

- [ ] **Step 1: Failing browser test:** in Add Multiple Products fill two rows and add a photo to row 1, with the upload answer held back by the test (it answers the upload itself, so no file is saved). Ask to remove row 2, let the upload finish while the question is open, then confirm. Row 1 still has its photo.
- [ ] **Step 2:** Change the files using the appendix. In `ProductBulkForm.remove` and `clearAll` everything after the question works on the rows of that moment, `setRows((prev) => ...)`, not on the rows from before the question.
- [ ] **Step 3:** All checks. Commit: `Notifications and questions in the product and website screens`.

### Task 6: Messages and questions in rates, people and settings

**Files:** Modify `RateRequests.tsx`, `LiveRates.tsx`, `pricing/RulesPanel.tsx`, `pricing/PriceSetupPanel.tsx`; then `Branches.tsx`, `Users.tsx`, `Customers.tsx`, `SchemeReports.tsx`, `Settings.tsx`. Test: `e2e/questions.spec.ts`.

**Interfaces:** Consumes `notify`, `askConfirm`, `askText` from Task 4.

- [ ] **Step 1: Failing browser test:** ask to delete a customer with an empty reason: "Please write a reason", no request is sent; with a reason the request holds that reason.
- [ ] **Step 2:** Rates and pricing screens, all checks, commit: `Notifications and questions in rates and pricing`.
- [ ] **Step 3:** The other five screens, all checks, commit: `Notifications and questions in people, schemes and settings`.

### Task 7: Shared form parts, Collection, Supplier, Counter and Department

This comes before Barcode and Bills, unlike the order in the design, because the two small windows there are built with these parts.

**Files:**
- Create: `saraappcms/src/components/form/fields.tsx`, `saraappcms/src/components/form/useZodForm.ts`, `saraappcms/src/utils/formSchemas.ts`
- Modify: `pages/Collections.tsx`, `pages/Masters.tsx`
- Test: `tests/form-schemas.test.ts`, `e2e/masters.spec.ts`

**Interfaces:**
- Produces: `TextField`, `TextAreaField`, `SelectField`, each the props of its HTML element plus `{ label: string; error?: string }`; `useZodForm(schema, defaultValues)`; `collectionSchema`, `supplierSchema`, `counterSchema`, `departmentSchema`, `balancePaymentSchema(balanceDue: number)`, `weightSchema`.

- [ ] **Step 1: Failing test**

```ts
const ok = (s, v) => s.safeParse(v).success;
assert.ok(ok(collectionSchema, { name: 'Bridal', description: '', image_url: '' }));
assert.ok(!ok(collectionSchema, { name: '', description: '', image_url: '' }));
const supplier = { code: 'sup-9', name: 'A', contact_person: '', phone: 'office 12', gstin: 'abc', city: '' };
assert.equal(supplierSchema.parse(supplier).code, 'SUP-9'); // phone and GSTIN stay free text
assert.equal(balancePaymentSchema(31906).parse({ amount: '31906', payment_mode: 'CASH' }).amount, 31906);
for (const amount of ['', '0', 'abc', '31907']) assert.ok(!ok(balancePaymentSchema(31906), { amount, payment_mode: 'CASH' }), amount);
assert.deepEqual(weightSchema.parse({ net: '9.5', gross: '10', reason: ' scale ' }), { net: 9.5, gross: 10, reason: 'scale' });
for (const net of ['', 'abc', '-1']) assert.ok(!ok(weightSchema, { net, gross: '10', reason: 'x' }), net);
```

- [ ] **Step 2:** Run, expected FAIL. Install `react-hook-form`, `zod`, `@hookform/resolvers` in the major versions of `sarawebsite`. Required texts: `min(1)` without trimming, as the server does. Boxes that make capitals today keep doing so, by the schema and the CSS class `uppercase`. Messages: "Please fill in the name" (code, branch in the same way), "Enter a valid positive amount" (below 1), "The balance is ₹31,906" (above it), "Enter a weight of 0 or more", "Please write a reason". Run, expected PASS.
- [ ] **Step 3:** Build the parts after `sarawebsite/src/components/forms/fields.tsx`, with the CMS colours. Label linked to its box, error below it with `role="alert"`, `noValidate` on the form, cursor to the first wrong box.
- [ ] **Step 4:** Move the 4 forms over. The request bodies stay exactly as today, `image_url: ... || null` included. The three `alert` in `Masters.tsx` become `notify.error`. Each box gets its label above it; the examples stay as placeholders. The form empties after saving as today, and keeps its text when the server refuses.
- [ ] **Step 5:** `masters.spec.ts` also covers a counter and a department, and the error text for an empty name. All checks. Commit: `Shared form parts, first in Collections, Suppliers, Counters and Departments`.

### Task 8: Stock screens and the weight window

**Files:** Create `saraappcms/src/components/WeightDialog.tsx`. Modify `PurchaseInwards.tsx`, `BarcodeDept.tsx`, `SellingCounter.tsx`, `StockLedger.tsx`. Test: `e2e/questions.spec.ts`.

**Interfaces:**
- Consumes: `Dialog`, `notify`, `askText`, `weightSchema`, form parts.
- Produces: `WeightDialog({ net, gross, onSave, onCancel }: { net: number; gross: number; onSave: (v: { net: number; gross: number; reason: string }) => Promise<void>; onCancel: () => void })`.

- [ ] **Step 1: Failing browser test:** the lists of `/barcode-dept` answered by the test with one tagged piece; correct its weight with net `abc`: error text, no request. With 9.5, 10 and a reason: the request holds `corrected_net_weight_gm: 9.5`, `corrected_gross_weight_gm: 10` and the reason.
- [ ] **Step 2:** Build the window and change the four screens using the appendix. After a message the cursor stays in the scan box; check this by scanning the same code twice.
- [ ] **Step 3:** All checks. Commit: `Notifications, questions and the weight window in the stock screens`.

### Task 9: Bills and the balance payment window

**Files:** Create `saraappcms/src/components/BalancePaymentDialog.tsx`. Modify `Invoices.tsx`, `.oxlintrc.json`, `e2e/support/popups.ts`. Test: `e2e/billing.spec.ts`.

**Interfaces:**
- Consumes: `Dialog`, `notify`, `askConfirm`, `askText`, `balancePaymentSchema`, form parts.
- Produces: `BalancePaymentDialog({ invoiceNumber, balanceDue, onSave, onCancel }: { invoiceNumber: string; balanceDue: number; onSave: (v: { amount: number; payment_mode: 'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER' }) => Promise<void>; onCancel: () => void })`. Starts with the full balance and UPI, as today.

- [ ] **Step 1: Failing browser tests:** (a) the server's refusal (answered by the test with 400) leaves the window open with the typed amount and shows the error; (b) two quick clicks on Save send one request; (c) after reversing a bill, "Keep for inspection" and Escape send no `/restock` request, "Restock to counter" sends one.
- [ ] **Step 2:** Build the window and change `Invoices.tsx` using the appendix. `onSave` throws on failure; the window closes only after success, and Save is off while saving. The reversal itself is already saved when the restock question appears, so signing out there means "Keep for inspection".
- [ ] **Step 3:** `grep -rnE "\b(window\.)?(alert|confirm|prompt)\(" src` finds nothing. Add `"no-alert": "error"` to the rules in `.oxlintrc.json`; `npm run lint` passes, and fails on a trial `alert('x')`. Remove the browser pop-up part from `popups.ts`: from now on any browser pop-up fails a test.
- [ ] **Step 4:** All checks. The figures of `billing.spec.ts` are the same as in Task 2. Commit: `Notifications, questions and balance payment window in Jewellery Bills`.

### Task 10: Full check

- [ ] **Step 1:** All checks, plus `npm test` in `saraappbackend` and `sarawebsite` (494 and 55 pass). With Docker running, also run the backend's own database tests: `TEST_DATABASE_URL` set to an empty, migrated database `sara_unit_test` in the same throwaway container. They are skipped today, so compare any failure with `sarasoftware/main` before judging it.
- [ ] **Step 2:** `node scripts/first-load-size.mjs`: at most 20 KB above the number in Task 1. `zod` and `react-hook-form` are not in a file named by `index.html`.
- [ ] **Step 3:** Search the final `dist/` for the demo logins again, as in Task 1.
- [ ] **Step 4:** Go through section 9 of the design point by point in the running CMS, in light, dark and phone width.
- [ ] **Step 5:** Write `docs/11-frontend-foundation/result.md`: what changed, what the owner will notice, how to run the browser tests, and anything not done. Commit: `Stage 1: result`. Ask the owner before pushing.

---

## Appendix: which message and which question

### Messages (141)

| Today | Becomes |
|---|---|
| `alert` with the server's answer or a success text, after the work is done | `notify.done` |
| `alert` before anything is sent, because something is missing or wrong | `notify.check` |
| `alert` in a `catch`, "No auth token found", and the list in `deleteMany` | `notify.error(err, <the text used today>)` |
| Live Rates, "The change is above 3%, so it waits for an Admin ..." | `notify.check` |

`return alert(...)` becomes the notice, then `return`.

### Yes or no (18)

The text is today's text, without a last line such as "Continue?". "Red" sets `danger: true`.

| Place | Title | Yes button | Red |
|---|---|---|---|
| Tables, up to 10 rows | Delete {n} items? | Delete | yes |
| Excel, delete products | Delete {n} products? | Delete | yes |
| Excel, undo upload | Undo this upload? | Undo | |
| Excel, undo although products changed since | Undo anyway? | Undo anyway | yes |
| Rate requests, approve | Approve these rates? | Approve | |
| Branches | Deactivate this branch? | Deactivate | yes |
| Categories, Collections, Products | Delete this category / collection / product? | Delete | yes |
| Customers | Delete this customer? | Delete | yes |
| Bills, after a reversal | Put the piece back in stock? | Restock to counter (no: Keep for inspection) | |
| Price Setup, save | Save price details? | Save | |
| Price Setup, undo | Remove these price details? | Remove | yes |
| Add Products, one row | Remove this row? | Remove | yes |
| Add Products, all rows | Clear the table? | Clear table | yes |
| Edit Product, unlock prices | Change the price details? | Continue | |
| Schemes | Approve this cancellation? | Approve | yes |
| Website content | Delete this {name}? | Delete | yes |

### Typed answer (12)

| Place | Title | Yes button | Text box | Red |
|---|---|---|---|---|
| Tables, more than 10 rows | Delete {n} items? | Delete | must equal {n} | yes |
| Rate requests, reject | Reject these rates? | Reject | optional | |
| Pricing rule, reject | Reject this rule? | Reject | optional | |
| Pricing rule, stop | Stop this rule? | Stop rule | required | |
| Customers, ask to delete | Ask to delete this customer? | Send request | required | |
| Customers, decide: approve | Delete this customer permanently? | Approve and delete | optional | yes |
| Customers, decide: reject | Reject this request? | Reject | optional | |
| Bills and Selling Counter, return pieces | Return pieces to the counter? | Return pieces | required | |
| Bills, cancel a pending bill | Cancel this pending bill? | Cancel bill (no: Keep bill) | starts with "Customer changed mind" | yes |
| Bills, reverse | Reverse this bill? | Reverse bill | required | yes |
| Purchase Inward, reverse | Reverse this purchase? | Reverse | required | yes |
| Users, Special-Day Billing | Enable / Disable Special-Day Billing? | Enable / Disable | starts with today's suggestion | |

An empty answer where one is suggested still sends today's standard text. The other 5 typed pop-ups are the two windows of
Tasks 8 and 9.
