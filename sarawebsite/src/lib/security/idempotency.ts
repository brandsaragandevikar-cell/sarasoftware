import 'server-only';
import { createHash } from 'node:crypto';
import { Redis } from '@upstash/redis';

/**
 * Remembers recent submissions so accidental double-sends (same idempotency key) and
 * repeated identical inquiries (same phone + same message) are ignored for a while.
 */
const TTL_SECONDS = 15 * 60;
const redis =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN ? Redis.fromEnv() : null;
const memory = new Map<string, number>();

export function fingerprint(parts: string[]): string {
  return createHash('sha256').update(parts.join('|').toLowerCase().replace(/\s+/g, ' ')).digest('hex').slice(0, 32);
}

/** Returns true the first time a key is seen within the TTL, false for repeats. */
export async function claimOnce(key: string): Promise<boolean> {
  const fullKey = `sara-web:once:${key}`;
  if (redis) {
    try {
      const res = await redis.set(fullKey, 1, { nx: true, ex: TTL_SECONDS });
      return res === 'OK';
    } catch {
      // fall through to memory
    }
  }
  const now = Date.now();
  const expires = memory.get(fullKey);
  if (expires && expires > now) return false;
  memory.set(fullKey, now + TTL_SECONDS * 1000);
  if (memory.size > 5000) for (const [k, v] of memory) if (v <= now) memory.delete(k);
  return true;
}
