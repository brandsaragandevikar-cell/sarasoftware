# Jewellery Showroom Website: Requirements Document

**Project:** Customer-facing website for a multi-branch jewellery showroom
**Frontend:** Next.js (App Router), connected to the existing Backend + CMS project
**Database:** Supabase (already set up in the Backend/CMS project)
**WhatsApp Inquiry Number:** +91 99133 87779

---

## 1. Project Overview

We need a premium, fast, SEO-friendly website for our jewellery showroom, which has multiple branches. The website must:

- Look elegant and premium, using a **light colour theme** that matches our logo.
- Fetch all content (products, categories, banners, branches, offers, etc.) from our **existing Backend/CMS API endpoints**. The website does **not** manage its own database.
- Use **Next.js** for server-side rendering (SSR), static generation (SSG/ISR), and strong SEO.
- Be built from **reusable components** so new sections can be added quickly.
- Be **secure** against spam, bots, and repeated form submissions.

---

## 2. Tech Stack

| Area | Technology | Purpose |
|---|---|---|
| Framework | **Next.js 15+ (App Router)** with **TypeScript** | SSR / SSG / ISR, routing, SEO |
| Styling | **Tailwind CSS** + **CSS custom properties (variables)** | Theme tokens that can be changed in one place |
| Data source | **Existing Backend/CMS REST API** (Supabase underneath) | Products, categories, banners, branches, etc. |
| Data fetching | Next.js `fetch` in Server Components with `revalidate` / cache tags | Fast pages, fresh data |
| Client state / caching | **TanStack Query** (only where client-side fetching is needed: filters, search, wishlist) | Client caching, loading states |
| Forms | **React Hook Form** + **Zod** (`@hookform/resolvers/zod`) | Form handling, validation, typed schemas |
| Slider | **Swiper.js** (with `EffectFade`) or **Embla Carousel** + fade plugin | Hero/banner and product sliders |
| Bot protection | **Cloudflare Turnstile** (preferred) or Google reCAPTCHA v3 | Invisible bot check on forms |
| Rate limiting | **Upstash Redis + `@upstash/ratelimit`** (or backend-side limit) | Block repeated submissions / request flooding |
| Icons | **Lucide React** + custom SVG icons | Lightweight icons |
| Images | **`next/image`** with Supabase Storage / CDN as remote source | Optimised, responsive images |
| SEO | Next.js Metadata API, `next-sitemap`, JSON-LD structured data | Search ranking, rich results |
| Analytics | Google Analytics 4 / Google Tag Manager, Meta Pixel (optional) | Visitor and inquiry tracking |
| Hosting | Vercel (recommended) or any Node.js hosting | Deployment |

---

## 3. Theme and Design System (Requirement 1)

### 3.1 Colour theme
- Use a **light, premium theme** (ivory/cream backgrounds, soft gold accents, dark text for contrast).
- All colours must **match the logo colours**. The exact hex values will be taken from the logo file and placed in the variables below.

### 3.2 All design values must be variables
Every colour, font, font size, spacing, radius, and shadow must come from **CSS variables** defined in **one file** (`src/styles/theme.css`). Changing the theme later must only require editing this one file. Tailwind will be configured to read from these variables.

```css
/* src/styles/theme.css  (placeholder values; replace with logo colours) */
:root {
  /* Brand colours (from logo) */
  --color-primary: #B8860B;        /* main gold from logo */
  --color-primary-light: #E6C77A;
  --color-primary-dark: #8A6508;
  --color-secondary: #7A1E2C;      /* second logo colour (e.g. maroon) */
  --color-accent: #D4AF37;

  /* Backgrounds */
  --bg-body: #FFFDF8;
  --bg-surface: #FFFFFF;
  --bg-muted: #F8F3EA;
  --bg-topbar: var(--color-secondary);
  --bg-footer: #2B2420;

  /* Text */
  --text-primary: #2B2420;
  --text-secondary: #6B5E55;
  --text-muted: #9A8F86;
  --text-on-primary: #FFFFFF;
  --text-link: var(--color-primary-dark);

  /* Borders and states */
  --border-color: #EADFCB;
  --color-success: #2E7D32;
  --color-error: #C62828;
  --color-warning: #ED6C02;

  /* Typography */
  --font-heading: 'Playfair Display', serif;
  --font-body: 'Poppins', sans-serif;
  --fs-xs: 0.75rem;
  --fs-sm: 0.875rem;
  --fs-base: 1rem;
  --fs-lg: 1.125rem;
  --fs-xl: 1.5rem;
  --fs-2xl: 2rem;
  --fs-3xl: 2.75rem;

  /* Spacing, radius, shadow */
  --space-section: 5rem;
  --container-max: 1280px;
  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-lg: 16px;
  --shadow-card: 0 4px 20px rgba(43, 36, 32, 0.08);
  --shadow-hover: 0 8px 30px rgba(43, 36, 32, 0.14);

  /* Animation */
  --transition-fast: 200ms ease;
  --transition-slow: 600ms ease;
  --slider-fade-duration: 1000ms;
}
```

### 3.3 Rules
- **No hard-coded colours or font sizes** inside components. Use only the variables / Tailwind tokens mapped to them.
- Fonts loaded via `next/font` (no layout shift).
- Fully **responsive**: mobile first, with breakpoints for mobile, tablet, laptop, and large desktop.
- Optional later: theme settings (colours, top bar text) can be controlled from the CMS.

---

## 4. Data Source and API Integration (Requirement 2)

### 4.1 Approach
- The website will **only read data from the existing Backend/CMS API endpoints**. It will not connect to Supabase directly with admin keys.
- All API calls go through **one API service layer** (`src/lib/api/`) so the base URL and headers are set in one place.
- API base URL and keys come from **environment variables**. Secret keys are used only on the server.
- Pages are rendered with **Server Components** (SSR/ISR) so search engines get fully rendered HTML.
- Use **ISR / on-demand revalidation**: when content is updated in the CMS, the CMS calls a website webhook (`/api/revalidate`) to refresh the affected pages.
- All API responses must have **TypeScript types** (generated from the Supabase schema or written manually).
- Handle errors properly: loading skeletons, empty states, and a friendly error page if the API is down.

### 4.2 Expected API endpoints (to confirm with the Backend/CMS project)

| Module | Endpoint (example) | Used on |
|---|---|---|
| Site settings | `GET /settings` | Logo, contact info, social links, top bar message |
| Top bar / announcements | `GET /announcements?active=true` | Top bar |
| Navigation / categories | `GET /categories?include=subcategories` | Header mega menu, category pages |
| Banners / sliders | `GET /banners?position=home_hero` | Home hero slider, page banners |
| Products | `GET /products?category=&subcategory=&metal=&purity=&price_min=&price_max=&sort=&page=` | Listing pages |
| Product detail | `GET /products/{slug}` | Product page |
| Collections | `GET /collections`, `GET /collections/{slug}` | Bridal, Daily Wear, Festive, etc. |
| Today's gold/silver rate | `GET /metal-rates/today` | Top bar / header / home widget |
| Branches | `GET /branches`, `GET /branches/{slug}` | Store locator, branch pages |
| Offers | `GET /offers?active=true` | Offers page, top bar, home |
| Testimonials | `GET /testimonials` | Home page |
| Blog / articles | `GET /blogs`, `GET /blogs/{slug}` | Blog (SEO) |
| Gallery / media | `GET /gallery` | Gallery page |
| FAQs | `GET /faqs` | FAQ page, product page |
| CMS pages | `GET /pages/{slug}` | About, Privacy Policy, Terms, etc. |
| Inquiry (submit) | `POST /inquiries` | Contact / product inquiry forms |
| Appointment (submit) | `POST /appointments` | Book store visit form |
| Newsletter (submit) | `POST /newsletter` | Footer form |
| Search | `GET /search?q=` | Header search |

### 4.3 Suggested data model (for reference and to align with the existing database)

- **categories**: id, name, slug, image, icon, description, sort_order, is_active, seo_title, seo_description
- **subcategories**: id, category_id, name, slug, image, sort_order, is_active
- **products**: id, name, slug, sku, category_id, subcategory_id, collection_ids, metal_type (gold / silver / platinum / diamond), purity (22K / 18K / 14K / 925), gross_weight, net_weight, stone_details, making_charges, price / price_on_request, gender (women / men / kids / unisex), occasion, images[], video_url, description, is_featured, is_new_arrival, is_bestseller, hallmark (BIS/HUID), is_active, seo fields
- **collections**: id, name, slug, banner_image, description, is_active
- **branches**: id, name, slug, address, city, state, pincode, phone, whatsapp, email, google_map_url, latitude, longitude, opening_hours, images[], is_active
- **banners**: id, title, subtitle, image_desktop, image_mobile, link, button_text, position, sort_order, start_date, end_date, is_active
- **announcements / top_bar**: id, message, link, bg_color (optional), start_date, end_date, is_active
- **offers**: id, title, description, image, terms, start_date, end_date, branch_ids, is_active
- **metal_rates**: id, metal, purity, rate_per_gram, date, branch_id (optional)
- **testimonials**: id, customer_name, city, rating, message, image, is_active
- **blogs**: id, title, slug, cover_image, content, author, published_at, tags, seo fields
- **faqs**: id, question, answer, category, sort_order
- **inquiries**: id, name, phone, email, message, product_id, branch_id, source_page, status, created_at, ip_hash
- **appointments**: id, name, phone, email, branch_id, preferred_date, preferred_time, purpose (bridal / custom design / repair / general), notes, status, created_at
- **newsletter_subscribers**: id, email, created_at

---

## 5. Reusable Components (Requirement 3)

All repeated UI must be built as **reusable, configurable components** (props-driven, typed, responsive).

### 5.1 Layout components
- `TopBar`: announcement / offer message (rotating if multiple), optional gold rate, phone, social icons
- `Header`: logo, mega menu navigation, search, wishlist, store locator, "Book Appointment" button
- `MegaMenu`: categories with subcategories, category images, featured product / banner inside the menu
- `MobileMenu`: slide-in drawer with accordion categories
- `Footer`: about, quick links, categories, branches list, contact, newsletter form, social links, copyright
- `Breadcrumb`: with JSON-LD breadcrumb schema
- `Container`, `Section`, `SectionHeading`: consistent spacing and titles

### 5.2 Slider components
- `Slider` (base): wraps Swiper/Embla; props for `effect` (`fade` | `slide`), autoplay, delay, loop, arrows, dots, slides per view, breakpoints
- `HeroSlider`: full-width banner slider using **fade in / fade out** effect
- `ProductSlider`: product cards in a carousel (New Arrivals, Bestsellers, Related)
- `CategorySlider`: round/square category tiles
- `TestimonialSlider`: customer reviews
- `ProductGallery`: product images with thumbnails, zoom on hover, full-screen lightbox, video support

### 5.3 Card components
- `Card` (base): image, title, subtitle, badge, footer slot; hover effect
- `ProductCard`: image (second image on hover), name, metal/purity, weight, price or "Price on Request", badges (New / Bestseller / Offer), wishlist icon, quick "Inquire" button
- `CategoryCard`, `CollectionCard`
- `BranchCard`: branch photo, address, timings, call / WhatsApp / directions buttons
- `OfferCard`, `BlogCard`, `TestimonialCard`

### 5.4 Form components (React Hook Form + Zod)
- `Form` wrapper: handles submit, loading state, success/error messages, bot check, and rate-limit errors
- Field components: `Input`, `Textarea`, `Select`, `PhoneInput` (Indian mobile validation), `DatePicker`, `Checkbox`, `RadioGroup`, `FileUpload` (optional, for custom design reference images)
- Ready forms built from these:
  - `ContactForm`
  - `ProductInquiryForm` (product auto-filled)
  - `BookAppointmentForm` (choose branch, date, time, purpose)
  - `CustomDesignForm` (upload reference image)
  - `NewsletterForm`
  - `CallbackRequestForm`
- Validation rules defined once as **Zod schemas** (`src/lib/validations/`) and reused on the client **and** on the server.
- Inline error messages, accessible labels, and a disabled submit button while sending.

### 5.5 Common UI components
- `Button` (variants: primary, secondary, outline, ghost, sizes), `Badge`, `Modal`, `Drawer`, `Accordion`, `Tabs`, `Pagination`, `Skeleton` loaders, `EmptyState`, `Toast` notifications
- `FilterSidebar` (metal, purity, price range, weight, occasion, gender, collection) and `SortDropdown`
- `SearchBar` with live suggestions (debounced)
- `GoldRateWidget`
- `FloatingActions` (scroll-to-top + WhatsApp, see section 8)

---

## 6. Form Security and Bot Protection (Requirement 4)

Multiple layers of protection must be used together:

### 6.1 Prevent duplicate / repeated submissions
1. **Client side:** disable the submit button and show a loader while the request is in progress (`isSubmitting` from React Hook Form). Prevent double-click.
2. **Client side cooldown:** after a successful submission, lock that form for **a few minutes (default 5 minutes, configurable)** with a message such as "Thank you! You can send another inquiry after X minutes." Store the timestamp in `localStorage`.
3. **Server side rate limiting (main protection):** all form submissions go through **Next.js Server Actions / Route Handlers**, which apply rate limiting with **Upstash Redis (`@upstash/ratelimit`)** using a sliding window, limited by **IP address + phone/email**.
   - Example: max **3 submissions per 10 minutes** per IP and per phone number.
   - Return HTTP `429 Too Many Requests` with a friendly message when exceeded.
4. **Idempotency key:** each form submission carries a unique key so the backend ignores accidental duplicates.
5. **Backend side:** the Backend/CMS API should also reject duplicate inquiries (same phone + same message within X minutes).

### 6.2 Bot and spam protection
1. **Cloudflare Turnstile** (invisible / managed mode) on every public form; the token is **verified on the server** before forwarding data to the backend.
2. **Honeypot field:** a hidden field that real users never fill; if filled, the request is silently rejected.
3. **Time-based check:** reject forms submitted faster than ~3 seconds after the page loads (typical bot behaviour).
4. **Server-side Zod validation** of every field (never trust client data), plus input sanitisation to prevent XSS / HTML injection.
5. **Middleware rate limiting** on API routes and search to block request flooding.

### 6.3 General website security
- **HTTPS only**, with security headers set in `next.config` / middleware:
  `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`
- **Secrets only in server environment variables**: never expose service keys with the `NEXT_PUBLIC_` prefix.
- Supabase **Row Level Security (RLS)** must stay enabled in the backend; the website only uses public read endpoints.
- **CORS** on the Backend API restricted to the website domain.
- Recommended: put the site behind **Cloudflare** or **Vercel Firewall** for DDoS / bot protection.
- Dependency security checks (`npm audit`, Dependabot).

---

## 7. Slider Animation (Requirement 5)

- Hero / banner sliders use a **fade in / fade out** transition (Swiper `EffectFade` with `crossFade: true`).
- Transition duration comes from the CSS variable `--slider-fade-duration` (default 1000 ms).
- Autoplay (default 5 seconds), **pause on hover**, loop, swipe support on mobile.
- Slide text/button can have a subtle fade-up animation after the image fades in.
- Separate **desktop and mobile images** per banner (from the CMS).
- First slide image loaded with `priority` for fast LCP; others lazy-loaded.
- Respect `prefers-reduced-motion`: disable autoplay/animations for users who prefer less motion.

---

## 8. Floating Buttons: Scroll to Top and WhatsApp (Requirement 6)

Placed at the **bottom-right corner**, fixed on all pages:

1. **WhatsApp inquiry button**
   - Opens: `https://wa.me/919913387779?text=<pre-filled message>`
   - Default message: "Hello, I would like to inquire about your jewellery."
   - On a product page, the message includes the product name, SKU and page link automatically.
   - Number stored in settings / environment variable so it can be changed later.
   - Optional gentle pulse animation and a tooltip "Chat with us".
   - Click tracked in analytics as an inquiry event.

2. **Scroll to top button**
   - Appears only after the user scrolls down (e.g. 400px).
   - Smooth scroll to the top.
   - Placed above the WhatsApp button, with fade-in/out.

Both must be accessible (aria-labels), not cover important content on mobile, and use theme variables for colours.

---

## 9. Header Area (Requirement 7)

### 9.1 Top bar
- A small bar at the very top of every page.
- Shows our **tagline** by default, or an **offer / announcement** when active (e.g. "Festive Offer: 0% making charges on gold jewellery").
- Message, link, and active dates are managed from the **CMS** (no code change needed).
- If multiple messages are active, they rotate with a fade effect.
- Optional on the right: today's gold rate, phone number, social icons.
- Optional close (×) button for the session.

### 9.2 Main navigation
- Logo on the left, navigation in the centre, icons (search, wishlist, store locator) and a "Book Appointment" button on the right.
- **Navigation is built dynamically from the CMS** categories and subcategories.
- **Mega menu** on desktop: category → list of subcategories, plus a category image or featured banner.

Example menu structure (final list comes from the CMS):

| Menu | Sub-items (examples) |
|---|---|
| **Gold** | Necklaces, Earrings, Rings, Bangles, Bracelets, Chains, Mangalsutra, Pendants, Nose Pins, Anklets |
| **Diamond** | Rings, Earrings, Pendants, Necklaces, Bangles, Solitaires |
| **Silver** | Jewellery, Articles, Pooja Items, Coins, Anklets |
| **Platinum** | Rings, Bands, Chains, Bracelets |
| **Collections** | Bridal, Daily Wear, Festive, Temple, Antique, Kundan, Polki, Lightweight |
| **Shop By** | Women, Men, Kids, Occasion, Price Range |
| **Gold & Silver Coins** | 22K/24K Coins, Bars |
| **Offers** | Current offers |
| **Our Stores** | All branches |
| **More** | About Us, Gallery, Blog, Contact |

- Header becomes **sticky** (with a smaller logo) when scrolling.
- Mobile: hamburger menu → drawer with accordion categories.

---

## 10. Pages / Sitemap

| Page | Route | Key content |
|---|---|---|
| Home | `/` | Top bar, hero fade slider, shop by category, new arrivals, collections, offers banner, bestsellers, gold rate, why choose us (BIS hallmark, certified diamonds, lifetime exchange, years of trust), our branches, testimonials, Instagram/gallery, blog, newsletter |
| Category | `/category/[slug]` | Banner, subcategories, product grid, filters, sort, pagination / load more |
| Subcategory | `/category/[slug]/[sub]` | Same as category, filtered |
| Collection | `/collections/[slug]` | Collection banner, story, products |
| Product detail | `/product/[slug]` | Image gallery + zoom, name, SKU, metal, purity, weight, stone details, price / price on request, hallmark info, WhatsApp inquiry, inquiry form, book appointment, branch availability, related products, FAQs |
| Search | `/search?q=` | Search results with filters |
| Offers | `/offers` | Active offers with terms |
| Store locator | `/stores` | All branches on a map + list, filter by city |
| Branch detail | `/stores/[slug]` | Address, map, timings, photos, phone, WhatsApp, directions, branch offers |
| Book appointment | `/book-appointment` | Appointment form (select branch, date, time, purpose) |
| Custom design | `/custom-jewellery` | Process steps + custom design form |
| Gold rate | `/gold-rate-today` | Today's gold/silver rates (good for SEO) |
| About us | `/about` | Story, legacy, values, certifications |
| Gallery | `/gallery` | Showroom and jewellery photos/videos |
| Blog | `/blog`, `/blog/[slug]` | Jewellery guides, care tips, trends |
| Wishlist | `/wishlist` | Saved products (localStorage), share list on WhatsApp |
| Contact | `/contact` | Contact form, all branches' contacts, map |
| FAQ | `/faq` | Accordion FAQs |
| Policies | `/privacy-policy`, `/terms`, `/exchange-policy` | CMS pages |
| 404 / Error | custom | Friendly page with links back to categories |

Optional for phase 2: jewellery size guide, ring size calculator, gold savings scheme page, digital catalogue PDF, compare products, customer login.

---

## 11. SEO Requirements

- **Server-side rendering / ISR** for all public pages (full HTML for search engines).
- Unique **meta title, description, and Open Graph / Twitter image** per page, using CMS SEO fields with sensible fallbacks.
- **Clean, readable URLs** using slugs (e.g. `/category/gold/necklaces`).
- **Canonical URLs** for filtered/paginated pages.
- Auto-generated **`sitemap.xml`** (including products, categories, branches, blogs) and **`robots.txt`**.
- **JSON-LD structured data:**
  - `Organization` / `JewelryStore` (with logo, social profiles)
  - `LocalBusiness` for **each branch** (address, geo, opening hours, phone): important for "jewellery shop near me" searches
  - `Product` (name, image, brand, offers when price is shown)
  - `BreadcrumbList`, `FAQPage`, `Article` (blog)
- Proper heading structure (one H1 per page), image `alt` text from CMS.
- Each branch should have its own page with local keywords (city name) for local SEO.
- Google Search Console and Google Business Profile links for each branch.

---

## 12. Performance Requirements

- Target **Lighthouse score 90+** (Performance, SEO, Accessibility, Best Practices).
- Core Web Vitals: **LCP < 2.5s, CLS < 0.1, INP < 200ms**.
- All images through `next/image` (WebP/AVIF, responsive sizes, lazy loading, blur placeholder).
- Code-splitting and dynamic imports for heavy components (slider, map, lightbox).
- API responses cached with ISR / cache tags; CDN caching for static assets.
- Fonts via `next/font`, minimal third-party scripts (load analytics with `next/script` `afterInteractive` / `lazyOnload`).

---

## 13. Accessibility

- WCAG 2.1 AA colour contrast (check gold-on-white text carefully).
- Full keyboard navigation (menus, sliders, modals).
- `aria-label`s on icon buttons; visible focus states.
- Respect `prefers-reduced-motion`.

---

## 14. Suggested Folder Structure

```
src/
├── app/
│   ├── (site)/
│   │   ├── page.tsx                  # Home
│   │   ├── category/[slug]/[[...sub]]/page.tsx
│   │   ├── collections/[slug]/page.tsx
│   │   ├── product/[slug]/page.tsx
│   │   ├── stores/page.tsx
│   │   ├── stores/[slug]/page.tsx
│   │   ├── offers/page.tsx
│   │   ├── book-appointment/page.tsx
│   │   ├── blog/...
│   │   └── [slug]/page.tsx           # CMS pages (about, policies)
│   ├── api/
│   │   ├── inquiry/route.ts          # rate limit + Turnstile + forward to backend
│   │   ├── appointment/route.ts
│   │   └── revalidate/route.ts       # CMS webhook
│   ├── layout.tsx
│   ├── sitemap.ts
│   └── robots.ts
├── components/
│   ├── layout/        # TopBar, Header, MegaMenu, MobileMenu, Footer
│   ├── slider/        # Slider, HeroSlider, ProductSlider, ...
│   ├── cards/         # Card, ProductCard, BranchCard, ...
│   ├── forms/         # Form, fields, ContactForm, InquiryForm, ...
│   ├── ui/            # Button, Modal, Badge, Skeleton, ...
│   └── common/        # FloatingActions, GoldRateWidget, Breadcrumb, ...
├── lib/
│   ├── api/           # API client + module services (products.ts, categories.ts, ...)
│   ├── validations/   # Zod schemas (shared client + server)
│   ├── security/      # rateLimit.ts, turnstile.ts, honeypot.ts
│   ├── seo/           # metadata helpers, JSON-LD builders
│   └── utils/
├── types/             # TypeScript types for API data
├── styles/
│   ├── theme.css      # ALL design variables (colours, fonts, spacing)
│   └── globals.css
└── middleware.ts      # security headers, rate limiting
```

---

## 15. Environment Variables

```env
# Backend / CMS
NEXT_PUBLIC_SITE_URL=https://www.example.com
API_BASE_URL=https://api.example.com          # server only
API_SECRET_KEY=xxxx                           # server only (if backend requires)
REVALIDATE_SECRET=xxxx                        # for CMS webhook

# Supabase (public read only, if any direct reads are needed)
NEXT_PUBLIC_SUPABASE_URL=xxxx
NEXT_PUBLIC_SUPABASE_ANON_KEY=xxxx

# Bot protection
NEXT_PUBLIC_TURNSTILE_SITE_KEY=xxxx
TURNSTILE_SECRET_KEY=xxxx

# Rate limiting
UPSTASH_REDIS_REST_URL=xxxx
UPSTASH_REDIS_REST_TOKEN=xxxx
FORM_COOLDOWN_MINUTES=5

# Contact
NEXT_PUBLIC_WHATSAPP_NUMBER=919913387779

# Analytics
NEXT_PUBLIC_GA_ID=G-XXXXXXX
```

---

## 16. Acceptance Criteria (Checklist)

- [ ] All colours, fonts, and spacing come from `theme.css` variables; changing one variable updates the whole site.
- [ ] Theme matches the logo colours and is light/premium.
- [ ] All data (menu, banners, products, branches, offers, top bar) loads from the existing Backend/CMS API; no hard-coded content.
- [ ] Pages are server-rendered and show full HTML in "View Source".
- [ ] Slider, card, and form components are reusable and used across pages.
- [ ] Forms use React Hook Form + Zod with validation on client and server.
- [ ] Double submission is impossible; repeated submissions within the cooldown period are blocked (client + server).
- [ ] Turnstile, honeypot, and time check active on all public forms.
- [ ] Hero slider uses fade in / fade out transitions.
- [ ] WhatsApp (+91 99133 87779) and scroll-to-top buttons are fixed at bottom-right on all pages.
- [ ] Top bar message is editable from the CMS and can show offers.
- [ ] Navigation shows categories with subcategories (mega menu on desktop, drawer on mobile).
- [ ] Each branch has its own page with map, timings, and LocalBusiness schema.
- [ ] Sitemap, robots.txt, meta tags, and structured data are in place.
- [ ] Lighthouse 90+ on mobile and desktop; fully responsive.
- [ ] Security headers configured; no secret keys exposed to the browser.

---

## 17. Information Needed from Our Side

1. Logo file (SVG/PNG) and exact brand colours (hex codes), if available
2. Backend/CMS API documentation (endpoint list, request/response format, auth method)
3. Final list of categories and subcategories (if not already in the CMS)
4. Branch details (addresses, timings, phone numbers, map links, photos)
5. Tagline for the top bar
6. Preferred fonts (or approval of suggested fonts)
7. Domain name and hosting preference
8. Social media links and Google Business Profile links
9. Whether prices are shown on the website or "Price on Request"
