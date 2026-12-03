import { describe, expect, it } from 'vitest';
import { getJwtSecret } from './jwt.config';

describe('getJwtSecret', () => {
  it('returns the configured secret', () => {
    expect(getJwtSecret({ JWT_SECRET: '  abc123  ', NODE_ENV: 'development' })).toBe('abc123');
  });

  it('fails fast when the secret is missing outside tests', () => {
    expect(() => getJwtSecret({ NODE_ENV: 'development' })).toThrow(/JWT_SECRET is not set/);
    expect(() => getJwtSecret({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET is not set/);
  });

  it('uses a test-only secret when running tests without configuration', () => {
    expect(getJwtSecret({ NODE_ENV: 'test' })).toMatch(/test-only/);
  });

  it('rejects short or placeholder secrets in production', () => {
    expect(() => getJwtSecret({ NODE_ENV: 'production', JWT_SECRET: 'short' })).toThrow(/too weak/);
    expect(() =>
      getJwtSecret({ NODE_ENV: 'production', JWT_SECRET: 'super_secret_key_change_me_in_prod_xxxxxxxx' }),
    ).toThrow(/too weak/);
    expect(getJwtSecret({ NODE_ENV: 'production', JWT_SECRET: 'a'.repeat(16) + 'b'.repeat(32) })).toHaveLength(48);
  });
});
