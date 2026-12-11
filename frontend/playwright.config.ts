import { defineConfig } from '@playwright/test';

/**
 * Runs against the local stack: start `python backend/scripts/dev.py --reset` first.
 * The journeys write real rows, so use a database you are happy to reset.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_URL ?? 'http://localhost:5173',
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure'
  },
  webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true }
});
