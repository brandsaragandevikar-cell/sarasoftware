# SARA Gandevikar Jewellers: Public Website (`sarawebsite`)

Next.js 15 (App Router, TypeScript, Tailwind CSS 4) customer website. It reads products, categories,
collections, branches and metal rates from the SARA backend API and never connects to the database directly.

Live: https://sara-website-nns2.onrender.com (Render service `sara-website`, see `../render.yaml`).

## Run locally

```bash
cp .env.example .env.local      # then set NEXT_PUBLIC_API_URL to your backend, e.g. http://localhost:3000/api
npm install
npm run dev                     # http://localhost:5174
npm run build && npm start      # production build
```

The site builds and runs even when the backend is down: pages show friendly empty states.

## Where things live

| What | Where |
|---|---|
| All colours, fonts, sizes, spacing, shadows, animation timings | `src/styles/theme.css` (one file) |
| Tailwind tokens mapped to those variables | `src/app/globals.css` |
| Phase 1 content not yet in the CMS: top bar messages, hero banners, offers/schemes, FAQs, About & policy pages, contact details, social links | `src/config/site.ts` |
| Correction of the Next.js photo service, put in by `npm install` / `npm ci` (photos stopped loading after a visitor left early) | `patches/image-disconnect-fix.cjs` |
| Backend API access (one client, safe mappers) | `src/lib/api/` |
| Form validation (shared by browser and server) | `src/lib/validations/forms.ts` |
| Bot protection & rate limiting | `src/lib/security/` and `src/app/api/forms/route.ts` |
| SEO helpers (metadata, JSON-LD) | `src/lib/seo/` |
| Components | `src/components/{layout,slider,cards,forms,ui,common,catalog}` |
| Correction of the React copy inside Next 15.5 (error 418), until the update to Next 16.2 or newer | `patches/react-hydration-fix.cjs` |
| Correction of the React copy inside Next 15.5 (a click on a link sometimes did nothing), until the update to Next 16.3.4 or newer | `patches/react-lost-click-fix.cjs` |

## Confidential data

The public API also returns pricing, making charges, component costs, barcodes, stock counts and staff
details. The mappers in `src/lib/api/catalog.ts` and `src/lib/api/stores.ts` keep only public fields
(name, images, metal, purity, weights, branch name/address/phone), so none of that data is ever sent to
the browser. Products always show **"Price on Request"**.

## Forms (contact, appointment, custom design, callback)

All forms post to `/api/forms`, which applies, in order: request-flood limit → honeypot → minimum fill
time (3 s) → Cloudflare Turnstile (when keys are set) → Zod validation → duplicate protection
(idempotency key + same-content check, 15 min) → 3 submissions per 10 minutes per IP and per phone/email.
The browser also disables the button while sending and locks the form for 5 minutes after success.

**Delivery:** a valid submission is saved in the backend and appears in **CMS → Website → Inquiries**
(sent server-to-server with the shared key `WEBSITE_API_KEY`, which must match the backend's). The customer
is also offered a pre-filled WhatsApp message to the store number ("Send on WhatsApp"). Set
`FORM_WEBHOOK_URL` to additionally POST every submission as JSON elsewhere.

### Switching on Turnstile and Upstash

1. Cloudflare dashboard → Turnstile → add site (your domain) → copy the **site key** and **secret key**.
2. Upstash console → create a Redis database → copy the **REST URL** and **REST token**.
3. On Render → `sara-website` → Environment, set:
   `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
4. Redeploy (`NEXT_PUBLIC_*` values are built into the page, so a new build is required).

Until then, the honeypot, time check, in-memory rate limits, cooldown and validation stay active.

## Refreshing content from the CMS

Pages cache API data for 5–60 minutes. The backend refreshes website content automatically after every
CMS > Website edit when `WEBSITE_URL` and `WEBSITE_REVALIDATE_SECRET` are set on the backend (the secret
must equal this site's `REVALIDATE_SECRET`). To refresh by hand:

```bash
curl -X POST https://<site>/api/revalidate -H "x-revalidate-secret: <secret>" \
     -H "content-type: application/json" -d '{"tags":["products","categories","website"]}'
```

## Website content from the CMS (Phase 2)

Top bar messages, hero banners, offers, testimonials, FAQs, About and policy pages, blog, gallery and
contact settings are managed in **CMS → Website** and read through `src/lib/api/website.ts`.
Any section with no CMS content falls back to `src/config/site.ts`, so the site never shows empty blocks.
Sub-categories (CMS → Categories → Parent Category) appear under their parent in the menus, and branch
pages show the page address, hours, map, coordinates and photo set in CMS → Branches.

New routes: `/blog`, `/blog/<slug>`, `/gallery`, `/pages/<slug>` (other CMS pages).
Blog and Gallery links appear in the menus once they have content.
