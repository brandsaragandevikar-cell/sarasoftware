import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { DEMO_LOGINS } from '../src/config/demoLogins.ts';

const src = new URL('../src/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, src), 'utf8');
const sourceFiles = readdirSync(src, { recursive: true, encoding: 'utf8' })
  .map((path) => path.replaceAll('\\', '/'))
  .filter((path) => /\.tsx?$/.test(path));

/** Makes a live build as Render does and returns how many of the 10 demo logins stand in its files. */
function demoLoginsInLiveBuild(setting: string | undefined) {
  const dir = mkdtempSync(join(tmpdir(), 'sara-cms-'));
  try {
    const { VITE_DEMO_LOGINS: _, ...env } = process.env;
    execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', dir, '--logLevel', 'error'], {
      cwd: new URL('..', import.meta.url),
      env: { ...env, NODE_ENV: 'production', ...(setting === undefined ? {} : { VITE_DEMO_LOGINS: setting }) },
    });
    const scripts = readdirSync(join(dir, 'assets')).filter((file) => file.endsWith('.js')).map((file) => readFileSync(join(dir, 'assets', file), 'utf8'));
    return Object.values(DEMO_LOGINS).filter(({ identifier }) => scripts.some((script) => script.includes(identifier))).length;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// The messages name only the file, never the login
describe('demo logins', () => {
  it('are in one file only', () => {
    assert.ok(sourceFiles.includes('config/demoLogins.ts') && Object.keys(DEMO_LOGINS).length === 10);
    for (const { identifier, secret } of Object.values(DEMO_LOGINS))
      for (const file of sourceFiles.filter((path) => path !== 'config/demoLogins.ts'))
        assert.ok(!read(file).includes(identifier) && !read(file).includes(secret), `${file} contains a demo login`);
  });

  it('are in the live build only when VITE_DEMO_LOGINS is "on"', () => {
    assert.equal(demoLoginsInLiveBuild(undefined), 0, 'without the setting');
    assert.equal(demoLoginsInLiveBuild('off'), 0, 'switched off');
    assert.equal(demoLoginsInLiveBuild('on'), 10, 'switched on');
  });

  it('are used by the login page only', () => {
    const uses = sourceFiles.filter((path) => /demoLogins|components\/DemoLogins/.test(read(path)));
    assert.deepEqual(uses.sort(), ['components/DemoLogins.tsx', 'pages/Login.tsx']);
  });
});
