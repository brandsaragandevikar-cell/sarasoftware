import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadBackendEnv, parseEnvContent } from './load-env';

describe('load-env', () => {
  it('parses quoted and unquoted env pairs without overwriting pre-existing variables', () => {
    const target: Record<string, string | undefined> = {
      JWT_SECRET: 'already-set-secret',
    };

    const loadedCount = parseEnvContent(
      [
        '# Comment line',
        'DATABASE_URL="postgresql://user:pass@localhost:5432/db"',
        "JWT_EXPIRES_IN='5m'",
        'JWT_SECRET="should-not-overwrite"',
        'PORT=3000',
      ].join('\n'),
      target,
    );

    expect(loadedCount).toBe(3);
    expect(target.DATABASE_URL).toBe('postgresql://user:pass@localhost:5432/db');
    expect(target.JWT_EXPIRES_IN).toBe('5m');
    expect(target.JWT_SECRET).toBe('already-set-secret');
    expect(target.PORT).toBe('3000');
  });

  it('loads the first matching env file from candidate paths', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sara-env-test-'));
    const envPath = path.join(tmpDir, '.env');
    fs.writeFileSync(envPath, 'DATABASE_URL="postgresql://localhost:5432/test_db"\nPORT=4000\n');

    const target: Record<string, string | undefined> = {};
    const matched = loadBackendEnv([path.join(tmpDir, '.missing'), envPath], target);

    expect(matched).toBe(envPath);
    expect(target.DATABASE_URL).toBe('postgresql://localhost:5432/test_db');
    expect(target.PORT).toBe('4000');

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});
