import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

/** localhost, 127.0.0.1 and private LAN addresses (192.168.x.x, 10.x.x.x, 172.16-31.x.x) on any port. */
const LOCAL_DEV_ORIGIN =
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/;

export function parseCorsOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

/**
 * Browser origins allowed to call the API.
 * - CORS_ORIGINS (comma separated) is always honoured, e.g.
 *   "https://www.saragandevikaronline.com,https://admin.saragandevikaronline.com".
 * - Outside production, local and LAN dev servers (CMS :5173, website :5174, Expo web :8081) are also allowed.
 * - In production without CORS_ORIGINS, cross-origin browser requests are refused.
 * Native mobile apps do not send an Origin header and are not affected by CORS.
 */
export function buildCorsOptions(env: Record<string, string | undefined> = process.env): CorsOptions {
  const allowList = new Set(parseCorsOrigins(env.CORS_ORIGINS));
  const allowLocal = env.NODE_ENV !== 'production';

  return {
    origin: (origin, callback) => {
      if (!origin) return callback(null, true); // same-origin, curl, server-to-server, native apps
      const normalized = origin.replace(/\/+$/, '');
      const allowed = allowList.has(normalized) || (allowLocal && LOCAL_DEV_ORIGIN.test(normalized));
      callback(null, allowed);
    },
    credentials: true,
  };
}
