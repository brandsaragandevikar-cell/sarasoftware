# Dashboard: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Dashboard of the CMS shows the business at one look, with real figures and the branch limits of today.

**Architecture:** A new read-only server module `dashboard` adds everything up in the database and answers two requests. The CMS page is made of small cards that only draw what the server sent. The two kept charts are not touched.

**Tech Stack:** NestJS, Prisma, PostgreSQL 15, vitest; React 19, React Query, ECharts, Tailwind 4, node:test, Playwright. No new library.

**Spec:** `docs/15-dashboard/design.md`

## Global Constraints

- Only reading: no change in the database schema, prices, bills, stock, website, mobile app or WhatsApp app.
- `ProductsByCategoryChart`, `GoldRateChart`, `goldRateTrend`, `productsByCategory` and `e2e/charts.spec.ts` stay as they are.
- Sale = `is_finalized` and status PAID or PARTIALLY_PAID, by `purchased_at`. Its value = `total_amount + scheme_redeemed_amount`.
- Days are Indian days (UTC + 330 minutes), whatever the computer or the database is set to.
- Colours only by the names of `src/index.css`; the words of the screen as in the design.
- A test never uses `saraappbackend/.env`. Database tests: `TEST_DATABASE_URL` on 127.0.0.1 with "test" in its name.
- Nothing is committed, pushed or put live without the owner's yes. `sarawebsite` has unfinished work of the owner: do not touch it.

## Review Focus

- No bills at all, or none in the period before: 0 and "No earlier sales", never "NaN%" or "Infinity%". (Tasks 1, 3)
- A bill at 11:30 pm or 0:30 am in India counts on its Indian day. (Task 2)
- A Branch Manager without a branch, or one who asks for the branch of another: refused, no figures. (Task 2)
- A customer without a name, a product without a photo, a very long product name: the card stays whole. (Tasks 3, 5)
- The server does not know the request yet or is down: message with "Try again", the kept charts still work. (Task 5)

---

### Task 1: The arithmetic of the server

**Files:** Create `saraappbackend/src/dashboard/dashboard.util.ts`; Test `saraappbackend/src/dashboard/dashboard.util.spec.ts`

**Interfaces, produces:**
- `PERIODS = [7, 30, 90, 365] as const`, `type PeriodDays`; `RANGES = ['1M','3M','6M','1Y'] as const`, `type SalesRange`
- `periodWindow(days: PeriodDays, now: Date): { from: Date; to: Date; before: Date }` — `from` is 00:00 in India, `days - 1` days ago; `to` is now; `before` is `days` days before `from`
- `changePct(now: number, before: number): number | null` — one decimal; null when `before` is 0
- `itemKind(material: string | null, diamondCt: number): 'Gold' | 'Diamond' | 'Silver' | 'Other'`
- `rangeStart(range, now): Date` and `salesPoints(days: { day: string; value: number; orders: number }[], range, now): { from: string; to: string; value: number; orders: number }[]` — 1M 30 days, 3M 13 weeks of 7 days ending today, 6M and 1Y calendar months including this one; empty ones are 0

- [x] Write failing tests: windows at 31 Dec 2026 01:00 India time; `changePct(112.5, 100) = 12.5`, `changePct(5, 0) = null`, `changePct(0, 0) = null`; kinds for GOLD, gold with 0.2 ct, SILVER, PLATINUM, null; the four ranges have 30, 13, 6 and 12 points and keep the total.
- [x] `npx vitest run src/dashboard/dashboard.util.spec.ts`: fails, file missing. Implement. Passes.

### Task 2: The two requests

**Files:** Create `dashboard.service.ts`, `dashboard.controller.ts`, `dashboard.module.ts`, `dto/dashboard-query.dto.ts` in `saraappbackend/src/dashboard/`; Modify `src/app.module.ts`; Test `src/dashboard/dashboard-db.spec.ts` (real database), `src/dashboard/dashboard.controller.spec.ts`

**Interfaces, produces:**
- `GET /api/dashboard/overview?days=30` → `DashboardOverview`
- `GET /api/dashboard/sales?range=1M` → `{ range, points }`
- Roles SUPER_ADMIN, ADMIN, SUPERVISOR, MANAGER. Any other value of `days` or `range`: 400.

```ts
interface DashboardOverview {
  days: PeriodDays;
  sales: Figure; orders: Figure; average: Figure; customers: Figure;   // Figure = { value: number; change: number | null }
  kinds: { name: 'Gold' | 'Diamond' | 'Silver' | 'Other'; value: number }[];
  grewMost: { name: string; more: number } | null;
  recentCustomers: { name: string; amount: number; at: string }[];     // 4
  topProducts: { name: string; photo: string | null; value: number; change: number | null }[]; // 3
  stock: { inStock: number; low: number; out: number };
  sip: { active: number; paid: number } | null;                        // null for a Supervisor
  alerts: { kind: 'LAST_PIECE' | 'NEW_CUSTOMER' | 'BILL_PAYMENT' | 'SIP_PAYMENT' | 'BILL_WAITING' | 'ENQUIRY'; name: string; amount?: number; at: string }[]; // 20
}
```

- [x] Write failing database tests, one bill of each status in two branches: only PAID and PARTIALLY_PAID count; a bill of 20,000 with 80,000 from Gold SIP counts 100,000; a bill at 18:29 and one at 18:31 UTC fall on two Indian days; the Manager gets only the own branch in every part; a Manager without a branch gets 403; the Supervisor gets all branches and `sip: null`; stock 2+/1/0 from barcoded pieces, sold ones not counted, a product without barcode left out; alerts newest first and none older than 7 days; an empty database gives zeros, nulls and empty lists.
- [x] Controller test: the roles on both requests are exactly the four.
- [x] Run, fails. Implement (Prisma `aggregate`/`groupBy`; raw SQL only for days, recent customers, stock and last pieces). Passes.

### Task 3: The words and numbers of the CMS

**Files:** Create `saraappcms/src/utils/dashboard.ts`; Test `saraappcms/tests/dashboard.test.ts`

**Interfaces, produces:** the types above; `changeText(change: number | null, days: number): { text: string; tone: 'up' | 'down' | 'none' }`; `insightsOf(o: DashboardOverview): { text; tone }[]`; `initials(name: string): string`; `ago(at: string, now: number): string`; `alertLine(a): { text: string; tone: 'bad' | 'info' | 'good'; to: string }`; `share(value, total): string`; `stockOf(stock): { total: number; percent: number }`

- [x] Failing tests: "12.5%" up, "3%" down, "No earlier sales"; initials "NS", "R", "?" for an empty name; "Just now", "5 min ago", "1 hr ago", "2 days ago"; no insight without sales; percentages of nothing are 0%.
- [x] Implement, `npm test` passes.

### Task 4: New charts

**Files:** Modify `saraappcms/src/components/charts/Charts.tsx` (only additions), `saraappcms/src/index.css` (`--sara-chart-3`, `--sara-chart-4` in both modes)

**Interfaces, produces:** `SalesChart({ points, range })`, `RingChart({ parts: { name; value; color }[]; big: string; small: string; format })`

- [x] `SalesChart`: area line in chart-1, tooltip with amount and number of orders. `RingChart`: PieChart, gap of 2 px between parts, big number in the middle. Both with a spoken description. `npm run build` passes.

### Task 5: The page

**Files:** Create `BusinessCards.tsx` (all new cards), `QuickActions.tsx` and `Card.tsx` in `saraappcms/src/components/dashboard/`, `saraappcms/src/utils/useNewInAddress.ts`; Modify `saraappcms/src/pages/Dashboard.tsx`, `src/config/rolePermissions.ts` (`BUSINESS_ROLES`, the four roles), `src/pages/Invoices.tsx` and `src/pages/Customers.tsx` (`?new=1` opens the window once and leaves the address), `e2e/screens.spec.ts` (new title); Test `saraappcms/e2e/dashboard.spec.ts`, `e2e/support/dashboard-data.ts`

- [x] Failing browser tests: Super Admin sees every card with the fixed figures; the period and the 1Y button ask the server again; Gold Booking says "Coming soon" and has no number; the Manager's request works on the real server; a Cashier sees no sales figures and the server answers 403; an error shows "Try again" and the kept charts; New Sale and Add Customer open their windows, and a reload does not open them again; nothing is wider than the screen at 390 px, light and dark.
- [x] Implement in the order of rows of the design. All browser tests pass, `e2e/charts.spec.ts` without a change.

### Task 6: All checks

- [x] `saraappbackend`: `npm test`, database tests, `npm run lint`, `npm run build`. `saraappcms`: `npm test`, `npm run lint`, `npm run build`, `npm run test:e2e`.
- [x] Pictures of the page: light, dark, phone; the kept charts against today's.
- [x] `docs/15-dashboard/result.md`; status in `design.md`.
