import { randomUUID } from 'node:crypto';
import { defineConfig } from '@playwright/test';

// A new password for the test staff in every run; the backend, the browser and the test workers share it
process.env.E2E_PASSWORD ??= randomUUID();

/** Browser tests of the CMS. They need Docker Desktop; see docs/11-frontend-foundation/design.md, section 6. */
export default defineConfig({
  testDir: 'e2e',
  // The files run side by side on one database, so each file changes only its own products, bills and lists
  workers: 6,
  retries: 0,
  reporter: [['list']],
  globalTeardown: './e2e/support/stop-database.mjs',
  use: {
    actionTimeout: 10_000,
    baseURL: 'http://127.0.0.1:4173',
    channel: 'chrome', // the Chrome of this PC
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  // Never reuse a server that is already running: it could belong to real data
  webServer: [
    {
      command: 'node e2e/support/start-backend.mjs',
      url: 'http://127.0.0.1:3100/api/docs',
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: 'npx vite build --outDir .e2e-dist --logLevel error && npx vite preview --outDir .e2e-dist --host 127.0.0.1 --port 4173 --strictPort',
      env: { VITE_BACKEND_URL: 'http://127.0.0.1:3100' },
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
