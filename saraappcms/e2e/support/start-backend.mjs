// Starts an empty PostgreSQL in Docker, fills it with the test staff and prices, and runs the backend on it.
// Playwright starts this file (see playwright.config.ts) and stops it after the tests.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { assertTestDatabase, testEnv } from './safety.mjs';
import { CONTAINER, removeDatabase } from './stop-database.mjs';

const backend = fileURLToPath(new URL('../../../saraappbackend/', import.meta.url));
const DATABASE_URL = 'postgresql://test:test@127.0.0.1:54329/sara_test';

if (spawnSync('docker', ['info'], { stdio: 'ignore' }).status !== 0) {
  console.error('Please start Docker Desktop, then run the tests again.');
  process.exit(1);
}

assertTestDatabase(DATABASE_URL);
const envFiles = ['.env', '.env.example'].map((name) => backend + name).filter(existsSync);
const env = {
  ...process.env,
  ...testEnv(envFiles.map((path) => readFileSync(path, 'utf8')), {
    NODE_ENV: 'test',
    PORT: '3100',
    DATABASE_URL,
    SEED_ADMIN_PASSWORD: process.env.E2E_PASSWORD ?? '',
    JWT_SECRET: randomBytes(32).toString('hex'),
    JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
    PRICING_WORKER: 'off',
    SEARCH_WORKER: 'off',
    // Not in the env files, but read by the backend
    MEILISEARCH_HOST: '',
    MEILISEARCH_API_KEY: '',
    MEILISEARCH_INDEX: '',
    RECEIPT_LINK_SECRET: '',
    TEST_DATABASE_URL: '',
    // Left empty this would mean the WhatsApp app on this PC; nothing listens on port 9
    SARACRM_BASE_URL: 'http://127.0.0.1:9',
  }),
};
if (!env.SEED_ADMIN_PASSWORD) throw new Error('E2E_PASSWORD is not set. Start the tests with "npm run test:e2e".');

removeDatabase();
execFileSync('docker', [
  'run', '--detach', '--rm', '--name', CONTAINER,
  '--tmpfs', '/var/lib/postgresql/data',
  '--publish', '127.0.0.1:54329:5432',
  '--env', 'POSTGRES_USER=test', '--env', 'POSTGRES_PASSWORD=test', '--env', 'POSTGRES_DB=sara_test',
  'postgres:15',
], { stdio: ['ignore', 'ignore', 'inherit'] });

// The image starts Postgres twice; only the second one listens on the network
for (let tries = 0; ; tries++) {
  const ready = spawnSync('docker', ['exec', CONTAINER, 'pg_isready', '-h', '127.0.0.1', '-U', 'test', '-d', 'sara_test'], { stdio: 'ignore' });
  if (ready.status === 0) break;
  if (tries === 60) throw new Error('The test database did not start');
  await wait(500);
}

const run = (...args) => execFileSync(process.execPath, args, { cwd: backend, env, stdio: 'inherit' });
run('node_modules/prisma/build/index.js', 'migrate', 'deploy');
run('prisma/seed.ts');
run('prisma/seed-schemes.ts');
run('test/e2e-fixtures.mjs');
// Not into dist/, which a running "npm run start:dev" uses
run('node_modules/typescript/bin/tsc', '-p', 'tsconfig.build.json', '--outDir', '.e2e-dist', '--incremental', 'false', '--declaration', 'false', '--sourceMap', 'false');

const server = spawn(process.execPath, ['.e2e-dist/main'], { cwd: backend, env, stdio: 'inherit' });
server.on('exit', (code) => process.exit(code ?? 0));
