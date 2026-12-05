import { defineConfig, devices } from '@playwright/test';

process.env.E2E_RUN_ID ??= Date.now().toString(36);

/**
 * End-to-end tests run against a real local Supabase-compatible stack
 * (see e2e/stack/setup.sh) and a production build of the app.
 *   bash e2e/stack/setup.sh && npm run e2e
 */
export default defineConfig({
  testDir: './e2e/tests',
  globalSetup: './e2e/global-setup.ts',
  outputDir: './e2e/results',
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:4173',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } } }],
});
