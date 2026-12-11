# Security Architecture Guide — React / Next.js + Supabase

> **Purpose:** The security standard for authentication, token and refresh handling, request/response logging, centralized error handling and request retries in our Next.js + Supabase application.
>
> **Priority:** Security first. When convenience and security conflict, security wins.

---

## 0. A Reality Check: "Nobody Can Breach Us"

No system is impossible to break. Real security means:

1. **Defense in depth.** Several independent layers, so that one failure (an XSS bug, a leaked key, a bad dependency) does not become a full breach.
2. **Least privilege.** Every token, key, user and function can do only what it must.
3. **Small blast radius.** Short-lived credentials, revocable sessions and row-level isolation.
4. **Detection.** Safe logging and alerts, so an attack is noticed and stopped.

This guide uses all four.

---

## 1. Target Architecture

```
 Browser (React UI)
   │  HttpOnly / Secure / SameSite cookies only. No tokens in JS storage.
   ▼
 Next.js server  ── proxy.ts / middleware.ts → refreshes session on every request
   │               Server Components / Server Actions / Route Handlers
   │               → verify user with supabase.auth.getUser() / getClaims()
   │               → central logger (redacted) + error normalizer + retry
   ▼
 Supabase
   ├─ Auth (GoTrue): short JWTs, rotating refresh tokens, MFA
   ├─ Postgres: RLS on EVERY table (the final line of defense)
   ├─ Storage: bucket policies
   └─ Edge Functions: verify JWT, secrets server-side only
```

**Core rule: the database protects itself.** Even if the frontend is fully compromised, Row Level Security (RLS) must stop a user from reading or changing anyone else's data.

### 1.1 Two security tiers. Pick one deliberately.

| | **Tier A: Standard (Supabase SSR default)** | **Tier B: Maximum (Backend-for-Frontend)** |
|---|---|---|
| Where Supabase is called | Browser and server | **Server only** (Server Actions / Route Handlers) |
| Session cookies | Set by `@supabase/ssr`; readable by JS so the browser client works | **`HttpOnly`**; JS can never read them |
| XSS can steal session? | Possible (mitigated by CSP + short JWT + rotation) | **No.** XSS can only act while the page is open |
| Realtime / client subscriptions | Easy | Needs a server relay or a short-lived scoped token |
| Recommended for | Most apps | **Admin panels, finance, health, PII-heavy apps** |

> **Our recommendation:** **Tier B** for anything handling sensitive data. If you need Tier A, all of §5 (CSP) and §3 (short expiry) become mandatory, not optional.

---

## 2. Authentication & Token Storage

### 2.1 Storage rules (non-negotiable)

| Store | Allowed? | Why |
|---|---|---|
| `localStorage` / `sessionStorage` | ❌ **Never** for tokens | Readable by any script on the page |
| IndexedDB | ❌ Never for tokens | Same problem |
| JS memory (React state/ref) | ⚠️ Only short-lived access tokens, and only if unavoidable | Lost on reload; still reachable by XSS while the page is open |
| `HttpOnly; Secure; SameSite=Lax` cookie | ✅ **Yes** | JS cannot read it; browser sends it automatically |
| User profile / role in client storage | ❌ Never trusted for decisions | UI hint only, re-verified on the server |

### 2.2 Supabase keys

| Key | Where it may live | Notes |
|---|---|---|
| **Publishable / anon key** (`sb_publishable_...` or legacy `anon`) | Client (`NEXT_PUBLIC_...`) | Public by design. Safe **only because RLS is on** |
| **Secret / service_role key** (`sb_secret_...` or legacy `service_role`) | **Server only**, never `NEXT_PUBLIC_` | Bypasses RLS. A leak means full database access |
| Database password / connection string | Server / CI secrets only | Never in the repo |
| JWT secret / signing keys | Never in app code | Prefer Supabase **asymmetric JWT signing keys** so you verify with public keys only |

Guardrail: import `server-only` in every file that touches secret keys, so Next.js fails the build if it leaks into a client bundle.

```ts
// lib/supabase/admin.ts
import 'server-only';
import { createClient } from '@supabase/supabase-js';

export const supabaseAdmin = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!,           // NEVER NEXT_PUBLIC_
  { auth: { persistSession: false, autoRefreshToken: false } }
);
// Use ONLY for trusted back-office jobs. Always re-check authorization yourself.
```

### 2.3 Server client (cookie-based session)

```ts
// lib/supabase/server.ts
import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function createSupabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            toSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, {
                ...options,
                httpOnly: true,        // Tier B: JS can never read the session
                secure: true,
                sameSite: 'lax',
                path: '/',
              })
            );
          } catch {
            // Called from a Server Component: proxy/middleware handles writes.
          }
        },
      },
    }
  );
}
```

> **Tier A note:** if you also use `createBrowserClient`, do **not** force `httpOnly: true`, because the browser client must read the cookie. That is exactly the trade-off described in §1.1.

### 2.4 Session refresh in `proxy.ts` (Next.js 16) / `middleware.ts` (Next.js ≤15)

```ts
// proxy.ts  (rename to middleware.ts and export `middleware` on Next.js ≤ 15)
import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, { ...options, httpOnly: true, secure: true, sameSite: 'lax' })
          );
        },
      },
    }
  );

  // IMPORTANT: verifies the JWT and refreshes it if expired. Do not remove.
  const { data: { user } } = await supabase.auth.getUser();

  const isProtected = request.nextUrl.pathname.startsWith('/dashboard')
                   || request.nextUrl.pathname.startsWith('/admin');
  if (!user && isProtected) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', request.nextUrl.pathname); // validate on use! (§7.3)
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|webp)$).*)'],
};
```

> ⚠️ The proxy/middleware is a **convenience gate, not the security boundary**. Every Server Action, Route Handler and database query must re-verify (§4).

### 2.5 Login and signup hardening

- Use **Server Actions** for `signInWithPassword` / `signUp` so credentials never touch client-side token code.
- Enable **email confirmation**, **leaked-password protection** and a **strong password policy** in Supabase Auth settings.
- Enable **MFA (TOTP / passkeys where available)**. Require **AAL2** for admin routes and sensitive actions (check `aal` in the JWT claims).
- Add **CAPTCHA** (hCaptcha / Cloudflare Turnstile) on signup, login and password reset.
- Keep Supabase Auth **rate limits** on, and add your own limiter on top (§7.4).
- Return **generic errors** ("Invalid email or password") to avoid account enumeration.
- Prefer OAuth/SSO with **PKCE** (the default in `@supabase/ssr`).

---

## 3. Refresh Token Handling

### 3.1 Rule: do not hand-write a refresh queue for Supabase

With Supabase, **`@supabase/ssr` and the proxy/middleware own token refresh**. Writing your own causes races and double refreshes, and with rotation turned on a double refresh can trigger reuse detection and log the user out.

### 3.2 Supabase Auth settings (Dashboard → Authentication)

| Setting | Recommended | Why |
|---|---|---|
| JWT expiry | **600–900 s (10–15 min)**; don't go below ~5 min | Limits a stolen access token's lifetime |
| Refresh token rotation | **ON** | Each refresh issues a new refresh token |
| Reuse detection / reuse interval | **ON**, short interval (default ~10 s) | Reuse of an old token revokes the whole session family |
| Session time-box | e.g. **12–24 h** (sensitive apps: 8 h) | Forces re-login eventually |
| Inactivity timeout | e.g. **30–60 min** for sensitive apps | Abandoned sessions die |
| Single session per user | Consider for admin accounts | Limits parallel stolen sessions |
| JWT signing keys | **Asymmetric** (RS256/ES256) | Verify with public JWKS; no shared secret to leak |

### 3.3 Verifying identity on the server

| Method | Use it for | Trust level |
|---|---|---|
| `supabase.auth.getUser()` | Auth decisions (checks with Supabase Auth, catches revoked sessions) | ✅ Trusted |
| `supabase.auth.getClaims()` | Fast checks; verifies the JWT signature locally with asymmetric keys | ✅ Trusted (until JWT expiry) |
| `supabase.auth.getSession()` | **Never** for server-side authorization; it reads the cookie without verifying it | ❌ Not trusted |

### 3.4 Logout = real revocation

```ts
'use server';
import { createSupabaseServer } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';

export async function logout(scope: 'local' | 'global' = 'local') {
  const supabase = await createSupabaseServer();
  await supabase.auth.signOut({ scope }); // revokes refresh token server-side, clears cookies
  redirect('/login');
}
// Offer "Log out of all devices" → scope: 'global'.
// After password change or suspected compromise → force global sign-out.
```

- Logout must **never trigger a refresh**. If the token is already expired, just clear cookies and redirect.
- To ban a user: `supabaseAdmin.auth.admin.updateUserById(id, { ban_duration: '876000h' })` plus a global sign-out.

### 3.5 Your own APIs (non-Supabase) that need a token

If a custom backend needs a bearer token, use a **single-flight** refresh on the server:

```ts
// One in-flight refresh per process; every caller awaits the same promise.
let refreshing: Promise<string> | null = null;

export function getFreshToken(refreshFn: () => Promise<string>) {
  refreshing ??= refreshFn().finally(() => { refreshing = null; });
  return refreshing;
}
```

- No `setTimeout` flags. Reset state explicitly on success or failure.
- On refresh failure: clear the session once, reject all waiters, redirect to `/login`.
- Never retry a refresh that returned 400/401 (§6).

---

## 4. Authorization — Server & Database Enforced

### 4.1 Three layers, all required

1. **UI:** hide what the user can't do (cosmetic only).
2. **Server:** every Server Action / Route Handler calls `requireUser()` / `requireRole()`.
3. **Database:** RLS policies enforce the same rules even if layers 1–2 fail.

```ts
// lib/auth/guards.ts
import 'server-only';
import { createSupabaseServer } from '@/lib/supabase/server';
import { AppError } from '@/lib/errors';

export async function requireUser() {
  const supabase = await createSupabaseServer();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) throw new AppError('UNAUTHENTICATED', 401);
  return { supabase, user };
}

export async function requireRole(role: 'admin' | 'editor') {
  const ctx = await requireUser();
  // Role comes from app_metadata (server-controlled), NEVER user_metadata (user-editable)
  if (ctx.user.app_metadata?.role !== role) throw new AppError('FORBIDDEN', 403);
  return ctx;
}
```

> ⚠️ **`user_metadata` is editable by the user.** Never use it for roles or permissions. Use `app_metadata`, a `user_roles` table protected by RLS, or a **Custom Access Token Hook** that adds role claims to the JWT.

### 4.2 Row Level Security templates

```sql
-- 1. Enable RLS on EVERY table in exposed schemas (public, etc.)
alter table public.projects enable row level security;
alter table public.projects force row level security;

-- 2. Owner-only access
create policy "owner can read" on public.projects
  for select to authenticated
  using ( (select auth.uid()) = owner_id );

create policy "owner can insert" on public.projects
  for insert to authenticated
  with check ( (select auth.uid()) = owner_id );

create policy "owner can update" on public.projects
  for update to authenticated
  using ( (select auth.uid()) = owner_id )
  with check ( (select auth.uid()) = owner_id );   -- prevents changing owner_id

create policy "owner can delete" on public.projects
  for delete to authenticated
  using ( (select auth.uid()) = owner_id );

-- 3. Role-based access via a protected roles table
create table private.user_roles (user_id uuid primary key references auth.users, role text not null);
-- private schema is NOT exposed through the API

create or replace function private.has_role(r text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from private.user_roles where user_id = auth.uid() and role = r);
$$;

create policy "admins read all" on public.projects
  for select to authenticated
  using ( private.has_role('admin') );

-- 4. Revoke default broad grants where not needed
revoke all on public.audit_log from anon, authenticated;
```

**RLS rules:**
- No table in an exposed schema without RLS. Run the **Supabase Security Advisor** before every release.
- `security definer` functions go in a **non-exposed schema**, always with `set search_path = ''`.
- Separate policies per operation (select/insert/update/delete); always add `with check` on insert/update.
- Do not give `anon` any access unless the data is truly public.
- **Storage:** private buckets by default, with policies on `storage.objects` (e.g. folder = `auth.uid()`), signed URLs with short expiry, and file type/size limits.
- **Edge Functions:** keep JWT verification on; re-check authorization inside the function.
- Write **RLS tests** (e.g. pgTAP or integration tests as user A trying to read user B's rows).

---

## 5. Browser Hardening (Required in Tier A, Strongly Recommended in Tier B)

### 5.1 Content Security Policy with nonces

```ts
// in proxy.ts: generate a nonce per request
const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
const csp = [
  `default-src 'self'`,
  `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
  `style-src 'self' 'nonce-${nonce}'`,
  `img-src 'self' blob: data: https://<project>.supabase.co`,
  `connect-src 'self' https://<project>.supabase.co wss://<project>.supabase.co`,
  `font-src 'self'`,
  `object-src 'none'`,
  `base-uri 'self'`,
  `form-action 'self'`,
  `frame-ancestors 'none'`,
  `upgrade-insecure-requests`,
].join('; ');
response.headers.set('Content-Security-Policy', csp);
request.headers.set('x-nonce', nonce);
```

### 5.2 Security headers (`next.config.ts`)

```ts
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

export default {
  poweredByHeader: false,
  async headers() { return [{ source: '/(.*)', headers: securityHeaders }]; },
};
```

### 5.3 XSS hygiene

- Never use `dangerouslySetInnerHTML` with user content. If you must render HTML, sanitize with **DOMPurify**.
- Never build URLs from user input without validating the scheme (block `javascript:`).
- Validate **every** input on the server with **Zod** (or Valibot), even if the client already validated it.

---

## 6. Request Retries (Safe Retry Policy)

### 6.1 What may be retried

| Condition | Retry? |
|---|---|
| Network error / timeout on **GET / HEAD** (idempotent) | ✅ Yes |
| `408`, `429`, `502`, `503`, `504` | ✅ Yes (respect `Retry-After`) |
| `500` | ⚠️ Only for idempotent requests, max 1–2 times |
| `POST` / `PATCH` / `DELETE` | ❌ No, **unless** you send an `Idempotency-Key` the server honors |
| `400`, `401`, `403`, `404`, `409`, `422` | ❌ **Never** (retrying won't fix it; 401/403 retries look like brute force) |
| Auth endpoints (login, refresh, OTP, reset) | ❌ **Never auto-retry** |

### 6.2 Implementation: exponential backoff + full jitter + timeout + cap

```ts
// lib/http/fetchWithRetry.ts
import { AppError, normalizeError } from '@/lib/errors';
import { logger } from '@/lib/logger';

const RETRYABLE_STATUS = new Set([408, 429, 502, 503, 504]);
const IDEMPOTENT = new Set(['GET', 'HEAD', 'OPTIONS']);

type Opts = RequestInit & { retries?: number; timeoutMs?: number; idempotencyKey?: string };

export async function fetchWithRetry(url: string, opts: Opts = {}) {
  const { retries = 3, timeoutMs = 10_000, idempotencyKey, ...init } = opts;
  const method = (init.method ?? 'GET').toUpperCase();
  const canRetry = IDEMPOTENT.has(method) || Boolean(idempotencyKey);
  const headers = new Headers(init.headers);
  if (idempotencyKey) headers.set('Idempotency-Key', idempotencyKey);

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { ...init, headers, signal: AbortSignal.timeout(timeoutMs) })
      .catch((e) => e as Error);

    const isNetErr = res instanceof Error;
    const status = isNetErr ? 0 : res.status;

    if (!isNetErr && res.ok) return res;

    const retryable = canRetry && (isNetErr || RETRYABLE_STATUS.has(status));
    if (!retryable || attempt >= retries) {
      throw isNetErr ? normalizeError(res) : await AppError.fromResponse(res);
    }

    const retryAfter = !isNetErr ? Number(res.headers.get('retry-after')) * 1000 : NaN;
    const backoff = Math.min(10_000, 2 ** attempt * 300);
    const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : Math.random() * backoff;

    logger.warn('http.retry', { url: safeUrl(url), method, status, attempt: attempt + 1, delayMs: Math.round(delay) });
    await new Promise((r) => setTimeout(r, delay));
  }
}

function safeUrl(u: string) {
  const url = new URL(u);
  url.search = '';               // never log query strings (may contain tokens/PII)
  return url.toString();
}
```

**Rules:**
- Maximum **3 retries** and a **total time budget** (~30 s). Users must not wait forever.
- Add a **circuit breaker** for flaky third-party APIs (stop calling for N seconds after repeated failures).
- For TanStack Query: `retry: (count, err) => isRetryable(err) && count < 3`, never the default retry on 4xx.

---

## 7. Network, CORS, CSRF & Abuse Protection

### 7.1 CORS
- Same-origin Next.js app → **no CORS needed**. Don't add it "just in case".
- Route Handlers called cross-origin → explicit allowlist only; **never `*` with credentials**.
- Supabase Edge Functions → return `Access-Control-Allow-Origin` for **your exact domains**, not `*`, when cookies/auth are involved.

### 7.2 CSRF
- Cookies: `SameSite=Lax` (or `Strict` for admin-only apps).
- Next.js **Server Actions** check `Origin` vs `Host` automatically. Keep `serverActions.allowedOrigins` minimal.
- Custom Route Handlers that change state: check the `Origin` header against an allowlist **and** require a custom header (e.g. `X-Requested-With`) or a CSRF token.
- Never change state on `GET`.

### 7.3 Open redirects
- Validate `?next=` redirect targets: allow only relative paths starting with `/` and not `//`.

### 7.4 Rate limiting
- Per-IP **and** per-user limits on login, signup, OTP, password reset, search and expensive endpoints (e.g. Upstash Ratelimit, Vercel Firewall, Cloudflare WAF).
- Return `429` with `Retry-After`.
- Add bot protection / WAF in front of the app.

### 7.5 Supabase project hardening
- **Enforce SSL** on database connections; enable **network restrictions** (IP allowlist) for direct DB access.
- Enable **MFA on every Supabase dashboard account**; use org roles with least privilege.
- Enable **PITR / backups** and test a restore.
- Disable unused auth providers; set **Site URL** and **Redirect URLs** to exact values (no wildcards in production).
- Don't expose schemas you don't need in the API settings.

---

## 8. Logging Requests & Responses (Safely)

### 8.1 What to log vs. never log

| ✅ Log | ❌ Never log |
|---|---|
| Request ID / correlation ID | `Authorization` header, cookies, `Set-Cookie` |
| Method, route **template** (`/api/projects/[id]`) | Access tokens, refresh tokens, API keys, `sb-*` cookies |
| Status code, duration, response size | Passwords, OTPs, MFA secrets, reset links |
| User ID (UUID), not email | Full request/response bodies |
| Error code + normalized message | Query strings (may contain tokens / `code=` / PII) |
| Retry attempts, rate-limit hits | Credit card, national ID, health data |
| Auth events (login ok/fail, logout, MFA, role change) | Raw stack traces sent **to the client** |

### 8.2 Central logger with automatic redaction

```ts
// lib/logger.ts
import 'server-only';
import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  redact: {
    paths: [
      '*.authorization', '*.Authorization', '*.cookie', '*.Cookie', '*["set-cookie"]',
      '*.password', '*.token', '*.access_token', '*.refresh_token', '*.apiKey',
      '*.secret', '*.otp', '*.code', 'headers.*',
    ],
    censor: '[REDACTED]',
  },
  base: { service: 'web', env: process.env.NODE_ENV },
});

// Extra safety net for free-text messages
const SECRET_PATTERNS = [
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, // JWTs
  /sb_(secret|publishable)_[A-Za-z0-9_-]+/g,                       // Supabase keys
  /Bearer\s+[A-Za-z0-9._-]+/gi,
];
export const scrub = (s: string) => SECRET_PATTERNS.reduce((acc, re) => acc.replace(re, '[REDACTED]'), s);
```

### 8.3 Request logging wrapper for Route Handlers

```ts
// lib/http/withLogging.ts
import { logger } from '@/lib/logger';
import { toHttpResponse } from '@/lib/errors';

export function withLogging(route: string, handler: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    const requestId = req.headers.get('x-request-id') ?? crypto.randomUUID();
    const start = performance.now();
    try {
      const res = await handler(req);
      logger.info({ requestId, route, method: req.method, status: res.status,
                    ms: Math.round(performance.now() - start) }, 'http.request');
      res.headers.set('x-request-id', requestId);
      return res;
    } catch (err) {
      return toHttpResponse(err, { requestId, route, method: req.method, start });
    }
  };
}
```

### 8.4 Log storage & monitoring
- Ship logs to a **secured** destination (Datadog, Better Stack, Axiom, Grafana Loki) with access control and retention limits (e.g. 30–90 days).
- Use **Sentry** (or similar) for errors with `sendDefaultPii: false` and a `beforeSend` that runs `scrub()`.
- Enable **Supabase Auth audit logs** and **Postgres logs**; keep a separate append-only `audit_log` table for sensitive actions (role changes, deletes, exports). It must be writable only by server code.
- **Alerts:** spikes in 401/403/429, many failed logins for one account, refresh-token reuse detection, service-role key usage from unexpected places, and new admin roles granted.
- **Browser console:** no `console.log` of user objects, tokens or API responses in production (strip with a lint rule or compiler option).

---

## 9. Centralized Error Handling & Normalization

### 9.1 One error shape for the whole app

```ts
// lib/errors.ts
export type ErrorCode =
  | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND' | 'VALIDATION'
  | 'CONFLICT' | 'RATE_LIMITED' | 'UPSTREAM' | 'TIMEOUT' | 'INTERNAL';

export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    public status: number,
    public publicMessage = defaultMessage(code),
    public details?: unknown,        // server-side only, never sent to client
  ) { super(publicMessage); }

  static async fromResponse(res: Response) {
    const map: Record<number, ErrorCode> = { 401: 'UNAUTHENTICATED', 403: 'FORBIDDEN', 404: 'NOT_FOUND',
      409: 'CONFLICT', 422: 'VALIDATION', 429: 'RATE_LIMITED', 408: 'TIMEOUT' };
    return new AppError(map[res.status] ?? (res.status >= 500 ? 'UPSTREAM' : 'INTERNAL'), res.status);
  }
}

function defaultMessage(code: ErrorCode) {
  return ({
    UNAUTHENTICATED: 'Please sign in again.',
    FORBIDDEN: 'You do not have permission to do this.',
    NOT_FOUND: 'Not found.',
    VALIDATION: 'Some fields are invalid.',
    CONFLICT: 'This item already exists or was changed.',
    RATE_LIMITED: 'Too many requests. Please wait and try again.',
    UPSTREAM: 'A service is temporarily unavailable.',
    TIMEOUT: 'The request timed out.',
    INTERNAL: 'Something went wrong.',
  } as const)[code];
}

// Map Supabase / PostgREST / Postgres / Auth errors → AppError
export function normalizeError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const e = err as { code?: string; status?: number; name?: string; message?: string };

  if (e?.name === 'TimeoutError' || e?.name === 'AbortError') return new AppError('TIMEOUT', 504);
  if (e?.name === 'AuthApiError' || e?.name === 'AuthSessionMissingError')
    return new AppError('UNAUTHENTICATED', 401, undefined, e);

  switch (e?.code) {
    case 'PGRST116': return new AppError('NOT_FOUND', 404, undefined, e);  // no rows for .single()
    case '23505':    return new AppError('CONFLICT', 409, undefined, e);   // unique violation
    case '23503':    return new AppError('CONFLICT', 409, undefined, e);   // FK violation
    case '23514':
    case '22P02':    return new AppError('VALIDATION', 422, undefined, e); // check / bad input
    case '42501':    return new AppError('FORBIDDEN', 403, undefined, e);  // RLS / permission denied
  }
  return new AppError('INTERNAL', 500, undefined, e);
}
```

> ⚠️ **Security note on RLS:** a `select` blocked by RLS usually returns **zero rows**, not an error. Treat "not found" and "not yours" the same (`404`) so attackers can't probe which IDs exist.

### 9.2 Converting to a safe HTTP response

```ts
// lib/errors.ts (continued)
import { logger, scrub } from '@/lib/logger';

export function toHttpResponse(err: unknown, ctx: { requestId: string; route: string; method: string; start: number }) {
  const appErr = normalizeError(err);
  logger[appErr.status >= 500 ? 'error' : 'warn']({
    requestId: ctx.requestId, route: ctx.route, method: ctx.method,
    status: appErr.status, code: appErr.code,
    ms: Math.round(performance.now() - ctx.start),
    internal: scrub(String((appErr.details as Error)?.message ?? '')),
  }, 'http.error');

  // Client gets ONLY: code, safe message, requestId. No stack, no SQL, no table names.
  return Response.json(
    { error: { code: appErr.code, message: appErr.publicMessage, requestId: ctx.requestId } },
    { status: appErr.status, headers: { 'x-request-id': ctx.requestId, 'cache-control': 'no-store' } },
  );
}
```

### 9.3 Server Actions: return results, don't throw raw errors

```ts
'use server';
export async function createProject(input: unknown) {
  try {
    const { supabase, user } = await requireUser();
    const data = ProjectSchema.parse(input);                     // Zod validation
    const { error } = await supabase.from('projects').insert({ ...data, owner_id: user.id });
    if (error) throw normalizeError(error);
    return { ok: true as const };
  } catch (err) {
    const e = normalizeError(err);
    logger.warn({ code: e.code }, 'action.createProject.failed');
    return { ok: false as const, error: { code: e.code, message: e.publicMessage } };
  }
}
```

### 9.4 Client-side handling
- Add `app/error.tsx` and `app/global-error.tsx` error boundaries that show a friendly message and the `requestId` (so support can find the log), **never** the raw error.
- One client-side handler for `UNAUTHENTICATED`: clear the UI state and redirect to `/login`. No retry loops.
- Production builds: never expose stack traces or source maps publicly (upload them privately to Sentry).

---

## 10. Supply Chain & Secrets Management

- Secrets live in the hosting provider's encrypted env vars (Vercel / Doppler / Vault), never in Git. Add **secret scanning** (GitHub secret scanning / gitleaks) and pre-commit hooks.
- Rotate Supabase secret keys and DB passwords on a schedule and **immediately** after any suspected leak or staff change.
- Lockfiles committed; use `npm ci` / `pnpm install --frozen-lockfile` in CI.
- **Dependabot / Renovate**, `npm audit`, and a tool like Socket or Snyk for malicious-package detection.
- Pin GitHub Actions to commit SHAs; give CI least-privilege tokens.
- Keep Next.js, React, `@supabase/ssr` and `@supabase/supabase-js` updated (subscribe to their security advisories).
- Separate Supabase projects for **dev / staging / prod**; never use production data or keys locally.

---

## 11. Testing & Verification

| Test | How |
|---|---|
| RLS isolation | Automated tests: user A cannot select/update/delete user B's rows; `anon` can't read private tables |
| Auth flows | E2E (Playwright): login, logout, global logout, expired session, MFA required for admin |
| Token theft simulation | Copy cookies to another browser, log out in the original, confirm the copy stops working |
| Refresh reuse | Replay an old refresh token and confirm the session family is revoked |
| Headers / CSP | securityheaders.com, CSP evaluator, browser console for CSP violations |
| Secrets in bundle | Search the `.next/static` output for `sb_secret_`, `service_role`, `eyJ` |
| Dependency scan | `npm audit`, Snyk/Socket in CI |
| Supabase Security Advisor | Zero errors before each release |
| Pen test | External penetration test before launch and yearly after |

---

## 12. Release Security Checklist

**Authentication & tokens**
- [ ] No tokens in `localStorage`, `sessionStorage` or IndexedDB
- [ ] Session cookies are `Secure`, `SameSite=Lax/Strict` (and `HttpOnly` in Tier B)
- [ ] JWT expiry 10–15 min; refresh rotation + reuse detection ON
- [ ] Session time-box and inactivity timeout configured
- [ ] Server code uses `getUser()` / `getClaims()`, never `getSession()`, for auth decisions
- [ ] Logout calls `signOut()` server-side; "log out everywhere" available
- [ ] MFA enforced for admins (AAL2); CAPTCHA on auth forms
- [ ] Secret/service_role key only in server-only files; not prefixed `NEXT_PUBLIC_`

**Authorization**
- [ ] RLS enabled on every table in exposed schemas (Security Advisor clean)
- [ ] Roles from `app_metadata` / protected table / auth hook, never `user_metadata`
- [ ] Every Server Action and Route Handler calls `requireUser()` / `requireRole()`
- [ ] Storage buckets private with policies; signed URLs short-lived

**Browser & network**
- [ ] CSP with nonces, HSTS, `X-Frame-Options: DENY`, `nosniff`, Referrer-Policy
- [ ] No wildcard CORS with credentials; exact Supabase redirect URLs
- [ ] CSRF: SameSite + Origin checks on state-changing routes
- [ ] Rate limiting on auth and expensive endpoints; WAF/bot protection

**Logging, errors & retries**
- [ ] Logger redacts tokens, cookies, passwords, query strings
- [ ] Clients only see `{ code, message, requestId }`
- [ ] Retries only on idempotent requests / retryable statuses, with jitter, cap and timeout
- [ ] Auth endpoints never auto-retried
- [ ] Alerts on auth failure spikes and refresh-token reuse

**Operations**
- [ ] Secret scanning + dependency scanning in CI
- [ ] Separate dev/staging/prod Supabase projects
- [ ] Backups/PITR enabled and restore tested
- [ ] Incident response plan: who rotates keys, how to force global sign-out, how to notify users

---

## 13. Incident Response Quick Plan

1. **Contain:** rotate the Supabase secret key / DB password; force global sign-out for affected users (or all users); ban compromised accounts.
2. **Investigate:** use `requestId`s, Auth audit logs, Postgres logs and the `audit_log` table.
3. **Fix:** patch the root cause (missing RLS policy, XSS, leaked key, vulnerable dependency).
4. **Notify:** inform affected users and regulators as legally required (GDPR: 72 hours).
5. **Learn:** write a postmortem and add a test or checklist item so it can't happen again.

---

> **Note:** Supabase and Next.js change quickly (e.g. new API key formats, asymmetric JWT signing keys, `getClaims()`, and `middleware.ts` → `proxy.ts` in Next.js 16). Check each setting against the current Supabase and Next.js docs when you implement it.
