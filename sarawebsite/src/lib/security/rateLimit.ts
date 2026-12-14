import 'server-only';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

/**
 * Sliding-window rate limiting.
 * - With UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN set: shared limits in Upstash Redis
 *   (works across server restarts and multiple instances).
 * - Without them: an in-memory fallback with the same rules, so protection is active from day one.
 */

export type LimitResult = { success: boolean; retryAfterSeconds: number };

type Rule = { limit: number; windowSeconds: number };

export const RULES = {
  form: { limit: 3, windowSeconds: 600 } satisfies Rule, // 3 submissions / 10 min per IP and per phone/email
  api: { limit: 60, windowSeconds: 60 } satisfies Rule, // general API / search flooding
  otp: { limit: 5, windowSeconds: 900 } satisfies Rule, // Gold SIP login: OTP requests / 15 min per phone
  otpIp: { limit: 20, windowSeconds: 900 } satisfies Rule, // ...and per IP (shared Wi-Fi)
  otpVerify: { limit: 10, windowSeconds: 900 } satisfies Rule, // OTP verification attempts / 15 min per phone
  otpVerifyIp: { limit: 40, windowSeconds: 900 } satisfies Rule, // ...and per IP
  pinLogin: { limit: 5, windowSeconds: 900 } satisfies Rule, // 4-digit MPIN login attempts / 15 min per phone
  pinLoginIp: { limit: 20, windowSeconds: 900 } satisfies Rule, // ...and per IP
};

const hasUpstash = Boolean(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);
const redis = hasUpstash ? Redis.fromEnv() : null;
const upstashLimiters = new Map<string, Ratelimit>();

function upstashLimiter(name: string, rule: Rule): Ratelimit {
  let limiter = upstashLimiters.get(name);
  if (!limiter) {
    limiter = new Ratelimit({
      redis: redis!,
      limiter: Ratelimit.slidingWindow(rule.limit, `${rule.windowSeconds} s`),
      prefix: `sara-web:${name}`,
      analytics: false,
    });
    upstashLimiters.set(name, limiter);
  }
  return limiter;
}

const memory = new Map<string, number[]>();

function memoryLimit(key: string, rule: Rule): LimitResult {
  const now = Date.now();
  const windowStart = now - rule.windowSeconds * 1000;
  const hits = (memory.get(key) ?? []).filter((t) => t > windowStart);
  if (hits.length >= rule.limit) {
    memory.set(key, hits);
    return { success: false, retryAfterSeconds: Math.ceil((hits[0] + rule.windowSeconds * 1000 - now) / 1000) };
  }
  hits.push(now);
  memory.set(key, hits);
  if (memory.size > 5000) {
    for (const [k, v] of memory) if (!v.some((t) => t > windowStart)) memory.delete(k);
  }
  return { success: true, retryAfterSeconds: 0 };
}

export async function rateLimit(name: keyof typeof RULES, identifier: string): Promise<LimitResult> {
  const rule = RULES[name];
  const key = `${name}:${identifier}`;
  if (redis) {
    try {
      const res = await upstashLimiter(name, rule).limit(identifier);
      return { success: res.success, retryAfterSeconds: Math.max(0, Math.ceil((res.reset - Date.now()) / 1000)) };
    } catch {
      // Redis unreachable: fall back to in-memory limits rather than blocking every customer.
    }
  }
  return memoryLimit(key, rule);
}

/** Checks every identifier (IP, phone, email); the first one over the limit blocks the request. */
export async function rateLimitAll(name: keyof typeof RULES, identifiers: string[]): Promise<LimitResult> {
  for (const id of identifiers.filter(Boolean)) {
    const res = await rateLimit(name, id);
    if (!res.success) return res;
  }
  return { success: true, retryAfterSeconds: 0 };
}

export function clientIp(headers: Headers): string {
  return (
    headers.get('cf-connecting-ip') ||
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headers.get('x-real-ip') ||
    'unknown'
  );
}
