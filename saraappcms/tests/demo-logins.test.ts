import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it } from 'node:test';
import { DEMO_LOGINS } from '../src/config/demoLogins.ts';

const src = new URL('../src/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, src), 'utf8');
const sourceFiles = readdirSync(src, { recursive: true, encoding: 'utf8' })
  .map((path) => path.replaceAll('\\', '/'))
  .filter((path) => /\.tsx?$/.test(path));

// The messages name only the file, never the login
describe('demo logins', () => {
  it('are in one file only', () => {
    assert.ok(sourceFiles.includes('config/demoLogins.ts') && Object.keys(DEMO_LOGINS).length === 10);
    for (const { identifier, secret } of Object.values(DEMO_LOGINS))
      for (const file of sourceFiles.filter((path) => path !== 'config/demoLogins.ts'))
        assert.ok(!read(file).includes(identifier) && !read(file).includes(secret), `${file} contains a demo login`);
  });

  it('are loaded only in development', () => {
    const uses = sourceFiles.filter((path) => /demoLogins|components\/DemoLogins/.test(read(path)));
    assert.deepEqual(uses.sort(), ['components/DemoLogins.tsx', 'pages/Login.tsx']);
    assert.ok(
      /import\.meta\.env\.DEV\s*\?\s*lazy\(\(\) => import\('\.\.\/components\/DemoLogins'\)\)\s*:\s*null/.test(read('pages/Login.tsx')),
      'Login.tsx must load DemoLogins only in development',
    );
  });
});
