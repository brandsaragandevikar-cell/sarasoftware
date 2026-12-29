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
- The phone menu and the cookie window load after the page (`next/dynamic`). Pages still load 9 to 17 KB more JavaScript than before (compressed).

This replaces the decision against both libraries in `docs/11-frontend-foundation/design.md`; the owner chose them on 29 December 2026.

## Still open
- The names of shadcn/ui's own colours (`bg-background`, `border-input` ...) are not mapped in `globals.css`. A part added later with `npx shadcn add` needs our colour names first.
- An independent review of this branch.
