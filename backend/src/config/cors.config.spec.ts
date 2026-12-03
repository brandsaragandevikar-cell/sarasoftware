import { describe, expect, it } from 'vitest';
import { buildCorsOptions, parseCorsOrigins } from './cors.config';

function isAllowed(env: Record<string, string | undefined>, origin: string | undefined): boolean {
  const options = buildCorsOptions(env);
  let result = false;
  (options.origin as (o: string | undefined, cb: (err: Error | null, allow?: boolean) => void) => void)(
    origin,
    (_err, allow) => {
      result = Boolean(allow);
    },
  );
  return result;
}

describe('cors config', () => {
  it('parses a comma separated origin list', () => {
    expect(parseCorsOrigins(' https://a.com/ , https://b.com ,, ')).toEqual(['https://a.com', 'https://b.com']);
  });

  it('allows local and LAN dev servers outside production', () => {
    const env = { NODE_ENV: 'development' };
    expect(isAllowed(env, 'http://localhost:5173')).toBe(true);
    expect(isAllowed(env, 'http://192.168.10.25:5173')).toBe(true);
    expect(isAllowed(env, 'https://evil.example.com')).toBe(false);
  });

  it('only allows configured origins in production', () => {
    const env = { NODE_ENV: 'production', CORS_ORIGINS: 'https://admin.saragandevikaronline.com' };
    expect(isAllowed(env, 'https://admin.saragandevikaronline.com')).toBe(true);
    expect(isAllowed(env, 'http://localhost:5173')).toBe(false);
    expect(isAllowed(env, 'https://evil.example.com')).toBe(false);
  });

  it('allows requests without an Origin header (native apps, server-to-server)', () => {
    expect(isAllowed({ NODE_ENV: 'production' }, undefined)).toBe(true);
  });
});
