# Menu button, price box, ECharts and shadcn/ui

Branch `feat/menu-charts-shadcn`, on top of `feat/blog-cms`. Not pushed, not live.

## CMS
- **Menu button** in the top bar: the menu becomes as narrow as its icons (57 px) and wide again (227.5 px, as before). Each browser remembers it (`src/store/menuStore.ts`, `src/components/Menu.tsx`).
- **Total + GST** is as wide as HUID on every row with purity Fixed, for all metals (`ItemTable.tsx`).
- **Charts**: the four charts use `echarts-for-react` (`src/components/charts/Charts.tsx`); Recharts is removed. Drawn as SVG, so the colours stay theme variables. The chart file is larger (577 KB, before 455 KB, uncompressed) but loads only on the Dashboard and the scheme reports.

## Website
- **shadcn/ui** is set up (`components.json`), in the shop's colours. Parts in `src/components/ui/`: button, badge, input, textarea, native-select, label, switch, tabs, dialog, sheet, collapsible, skeleton.
- Used by all buttons, badges, form boxes, the Gold SIP boxes, the phone menu, the filters and the cookie window.
- The FAQ keeps the browser's own `<details>`: the shadcn/ui accordion leaves closed answers out of the page, and Google would not read them.
- The phone menu and the cookie window load after the page (`src/hooks/useOnDemand.ts`). If that download fails, the page stays and the next tap tries again. Pages still load 8 to 17 KB more JavaScript than before (compressed).
- The phone menu closes when a tablet is turned and the wide menu appears.
- The colour names of shadcn/ui (`bg-background`, `border-input` ...) stand for our colours (`src/app/globals.css`).

### Adding another part
`npx shadcn add <name>`, then in the new file import `cn` from `@/lib/utils/cn` and take the package `cn` out of `package.json` again: only our own `cn` knows the names of our theme. The opening and closing movements of the parts need the package `tw-animate-css`, which is not installed; without it they simply appear.

This replaces the decision against both libraries in `docs/11-frontend-foundation/design.md`; the owner chose them on 29 December 2026.

## Checks (30 December 2026)
- CMS: 193 unit tests, 80 browser tests, lint without errors, build. Website: 71 unit tests, types, build.
- Website before and after, in pictures: the only change found in the design is the grey hint text in the Gold SIP boxes.
- Gold SIP with a made-up customer (login with MPIN and OTP, registration, enrolment, test payment, passbook, PDF): same steps, same data sent, same pictures. A real payment was not tried.
- Reviewed by the author only, not by a second person.

## Merged with feat/blog-cms (30 December 2026)
This branch now also has the fix for React error 418, the forwards from the old website (`docs/13-old-addresses/`) and the correction of the category pages. No file was changed on both sides. Checked together:

- CMS: 193 unit tests, 80 browser tests, lint, build. Website: 95 unit tests, types, build. Server: 576 unit tests; the 59 tests that need a database were left out, as the server did not change.
- All 2,390 old product addresses lead to the right page; an old product that is here leads to its own page.
- Error 418: 4 of 80 visits before, 0 of 80 now.
- Pictures, phone menu, cookie window, filters, contact form and Gold SIP: as before the merge.

For going live: the server answers 120 searches a minute for each caller, and each old product address is one search. The website is not counted when `WEBSITE_API_KEY` has the same value on both services. Without it, more than 120 a minute get only a temporary forward to the category.
