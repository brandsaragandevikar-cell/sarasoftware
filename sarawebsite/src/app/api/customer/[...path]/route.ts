import { NextResponse, type NextRequest } from 'next/server';
import { apiBaseUrl, backendOrigin } from '@/lib/api/client';
import { clientIp, rateLimit, rateLimitAll } from '@/lib/security/rateLimit';

/**
 * Customer API for online Gold SIP enrollment (Sara Suvarna Samruddhi).
 *
 * The browser only talks to this same-origin route. The customer's login token (from the backend's
 * phone-OTP login) is kept in an httpOnly cookie that page scripts cannot read, and only the
 * endpoints listed in ROUTES are forwarded to the backend.
 */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COOKIE = 'sara_customer_token';
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // backend customer tokens last 30 days
const ID = '[A-Za-z0-9_-]{1,64}';
const TIMEOUT_MS = 25_000;

type Route = {
  method: 'GET' | 'POST';
  pattern: RegExp;
  /** Backend path for the matched request path. */
  backend: (m: RegExpMatchArray) => string;
  auth: boolean;
};

const ROUTES: Route[] = [
  { method: 'GET', pattern: /^auth\/me$/, backend: () => '/customer/auth/me', auth: true },
  { method: 'POST', pattern: /^auth\/register$/, backend: () => '/customer/auth/register', auth: true },
  { method: 'GET', pattern: /^branches$/, backend: () => '/branches', auth: false },
  { method: 'GET', pattern: /^schemes\/config$/, backend: () => '/schemes/config?code=SUVARNA_SAMRUDDHI', auth: false },
  { method: 'POST', pattern: /^schemes\/self-enroll$/, backend: () => '/schemes/self-enroll', auth: true },
  { method: 'GET', pattern: /^schemes\/my-schemes$/, backend: () => '/schemes/my-schemes', auth: true },
  { method: 'GET', pattern: new RegExp(`^schemes/(${ID})/statement$`), backend: (m) => `/schemes/${m[1]}/statement`, auth: true },
  {
    method: 'POST',
    pattern: new RegExp(`^schemes/(${ID})/statement/download-link$`),
    backend: (m) => `/schemes/${m[1]}/statement/download-link`,
    auth: true,
  },
  {
    method: 'POST',
    pattern: new RegExp(`^schemes/(${ID})/receipts/(${ID})/download-link$`),
    backend: (m) => `/schemes/${m[1]}/receipts/${m[2]}/download-link`,
    auth: true,
  },
  { method: 'POST', pattern: /^scheme-payments\/initiate$/, backend: () => '/scheme-payments/initiate', auth: true },
  { method: 'POST', pattern: /^scheme-payments\/verify$/, backend: () => '/scheme-payments/verify', auth: true },
  { method: 'POST', pattern: /^scheme-payments\/record-failure$/, backend: () => '/scheme-payments/record-failure', auth: true },
];

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** Blocks cross-site POSTs: same-origin only, plus a custom header a plain HTML form cannot send. */
function isSameOrigin(req: NextRequest): boolean {
  if (req.headers.get('x-sara-web') !== '1') return false;
  const origin = req.headers.get('origin');
  if (!origin) return true;
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function callBackend(path: string, init: { method: string; token?: string; body?: unknown }) {
  try {
    const res = await fetch(`${apiBaseUrl()}${path}`, {
      method: init.method,
      headers: {
        Accept: 'application/json',
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data: data as Record<string, unknown> };
  } catch {
    return { status: 503, data: { message: 'The SARA server is not reachable right now. Please try again in a minute.' } };
  }
}

function setTokenCookie(res: NextResponse, token: string) {
  res.cookies.set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/customer',
    maxAge: COOKIE_MAX_AGE,
  });
}

function clearTokenCookie(res: NextResponse) {
  res.cookies.set(COOKIE, '', { httpOnly: true, path: '/api/customer', maxAge: 0 });
}

async function readBody(req: NextRequest): Promise<Record<string, unknown>> {
  const body = await req.json().catch(() => null);
  return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}

function phoneDigits(value: unknown): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

const IP_RULE_MAP = {
  otp: 'otpIp',
  otpVerify: 'otpVerifyIp',
  pinLogin: 'pinLoginIp',
} as const;

/** Per phone number: the rule's own limit. Per IP (shared showroom / office Wi-Fi): a looser limit. */
async function phoneAuthLimit(rule: keyof typeof IP_RULE_MAP, ip: string, phone: string) {
  const byIp = await rateLimit(IP_RULE_MAP[rule], ip);
  return byIp.success ? rateLimit(rule, phone) : byIp;
}

async function handleAuth(req: NextRequest, action: string) {
  const ip = clientIp(req.headers);

  if (action === 'logout') {
    const res = json({ success: true });
    clearTokenCookie(res);
    return res;
  }

  const body = await readBody(req);
  const phone = phoneDigits(body.phone);
  if (!/^[6-9]\d{9}$/.test(phone)) return json({ message: 'Please enter a valid 10-digit Indian mobile number.' }, 400);

  if (action === 'send-otp') {
    const limit = await phoneAuthLimit('otp', ip, phone);
    if (!limit.success) return json({ message: `Too many OTP requests. Please try again in ${Math.ceil(limit.retryAfterSeconds / 60)} min.` }, 429);
    const { status, data } = await callBackend('/customer/auth/send-otp', { method: 'POST', body: { phone: `+91${phone}` } });
    return json(
      {
        success: status < 400,
        message: data.message,
        hasPin: Boolean(data.hasPin),
        registrationCompleted: Boolean(data.registrationCompleted),
      },
      status,
    );
  }

  if (action === 'login-pin') {
    const pin = String(body.pin ?? '').trim();
    if (!/^\d{4}$/.test(pin)) return json({ message: 'Please enter your 4-digit numeric MPIN.' }, 400);
    const limit = await phoneAuthLimit('pinLogin', ip, phone);
    if (!limit.success) return json({ message: `Too many MPIN attempts. Please try again in ${Math.ceil(limit.retryAfterSeconds / 60)} min.` }, 429);

    const { status, data } = await callBackend('/customer/auth/login-pin', { method: 'POST', body: { phone: `+91${phone}`, pin } });
    const token = typeof data.access_token === 'string' ? data.access_token : '';
    if (status >= 400 || !token) return json({ message: data.message || 'MPIN login failed.' }, status >= 400 ? status : 401);

    const customer = (data.customer ?? null) as { registrationCompleted?: boolean } | null;
    const registrationCompleted = Boolean(data.registrationCompleted ?? customer?.registrationCompleted);
    const res = json({ success: true, registrationCompleted, hasPin: true, customer });
    setTokenCookie(res, token);
    return res;
  }

  // verify-otp
  const otp = String(body.otp ?? '').trim();
  if (!/^\d{6}$/.test(otp)) return json({ message: 'Please enter the 6-digit OTP.' }, 400);
  const limit = await phoneAuthLimit('otpVerify', ip, phone);
  if (!limit.success) return json({ message: `Too many attempts. Please try again in ${Math.ceil(limit.retryAfterSeconds / 60)} min.` }, 429);

  const { status, data } = await callBackend('/customer/auth/verify-otp', { method: 'POST', body: { phone: `+91${phone}`, otp } });
  const token = typeof data.access_token === 'string' ? data.access_token : '';
  if (status >= 400 || !token) return json({ message: data.message || 'OTP verification failed.' }, status >= 400 ? status : 401);

  const res = json({
    success: true,
    registrationCompleted: Boolean(data.registrationCompleted),
    hasPin: Boolean(data.hasPin),
    customer: data.customer ?? null,
  });
  setTokenCookie(res, token);
  return res;
}

async function handleSetPin(req: NextRequest) {
  const limit = await rateLimitAll('api', [`ip:${clientIp(req.headers)}`]);
  if (!limit.success) return json({ message: 'Too many requests. Please slow down.' }, 429);

  const token = req.cookies.get(COOKIE)?.value;
  if (!token) return json({ message: 'Please log in with your mobile number.' }, 401);

  const body = await readBody(req);
  const pin = String(body.pin ?? '').trim();
  if (!/^\d{4}$/.test(pin)) return json({ message: 'MPIN must be exactly 4 digits.' }, 400);

  const { status, data } = await callBackend('/customer/auth/set-pin', { method: 'POST', token, body: { pin } });
  if (status >= 400) {
    const res = json({ message: data.message || 'Could not save MPIN.' }, status);
    if (status === 401) clearTokenCookie(res);
    return res;
  }

  const nextToken = typeof data.access_token === 'string' ? data.access_token : '';
  const res = json({ success: true, message: data.message, hasPin: true, customer: data.customer ?? null }, status);
  if (nextToken) setTokenCookie(res, nextToken);
  return res;
}

async function handle(req: NextRequest, segments: string[], method: 'GET' | 'POST') {
  const path = segments.join('/');

  if (method === 'POST' && !isSameOrigin(req)) return json({ message: 'Request blocked.' }, 403);

  if (method === 'POST' && /^auth\/(send-otp|verify-otp|login-pin|logout)$/.test(path)) return handleAuth(req, path.split('/')[1]);
  if (method === 'POST' && path === 'auth/set-pin') return handleSetPin(req);

  const limit = await rateLimitAll('api', [`ip:${clientIp(req.headers)}`]);
  if (!limit.success) return json({ message: 'Too many requests. Please slow down.' }, 429);

  for (const route of ROUTES) {
    if (route.method !== method) continue;
    const match = path.match(route.pattern);
    if (!match) continue;

    const token = req.cookies.get(COOKIE)?.value;
    if (route.auth && !token) return json({ message: 'Please log in with your mobile number.' }, 401);

    const body = method === 'POST' ? await readBody(req) : undefined;
    const { status, data } = await callBackend(route.backend(match), { method, token: route.auth ? token : undefined, body });

    // Statement / receipt PDF links come back as backend-relative paths: make them absolute.
    if (status < 400 && /download-link$/.test(path)) {
      const link = (data.data ?? data) as { url?: string; path?: string };
      const url = link.url && /^https?:\/\//.test(link.url) ? link.url : link.path ? `${backendOrigin()}${link.path}` : '';
      return url ? json({ url }) : json({ message: 'Download link not available.' }, 502);
    }

    const res = json(data, status);
    if (status === 401 && route.auth) clearTokenCookie(res);
    return res;
  }

  return json({ message: 'Not found.' }, 404);
}

type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  return handle(req, (await ctx.params).path, 'GET');
}

export async function POST(req: NextRequest, ctx: Ctx) {
  return handle(req, (await ctx.params).path, 'POST');
}
